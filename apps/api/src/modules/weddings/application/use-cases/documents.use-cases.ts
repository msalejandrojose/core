import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  STORAGE_PORT,
  type StoragePort,
} from '../../../storage/application/ports/storage.port';
import { FileViewTokenService } from '../../../storage/infrastructure/http/file-view-token.service';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  canManageDocuments,
  canRequestSignatures,
  canSeeDocument,
  canUploadDocument,
  type DocumentKind,
  type WeddingRef,
} from '../../domain/services/planning';
import {
  canSeeWedding,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_PLANNING_REPOSITORY,
  type WeddingDocument,
  type WeddingPlanningRepositoryPort,
} from '../ports/wedding-planning-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';

export interface DocumentInput {
  fileId: string;
  title: string;
  kind?: DocumentKind;
  visibleToCouple?: boolean;
  visibleToVenue?: boolean;
  /** Pide la firma de los novios al subirlo. */
  requiresSignature?: boolean;
}

export interface DocumentView extends WeddingDocument {
  /** Le toca firmar al usuario que consulta. */
  mySignature: 'PENDING' | 'SIGNED' | 'DECLINED' | null;
  canManage: boolean;
}

export interface DocumentsView {
  canUpload: boolean;
  canRequestSignatures: boolean;
  canManage: boolean;
  documents: DocumentView[];
}

@Injectable()
export class DocumentsUseCases {
  constructor(
    @Inject(WEDDING_PLANNING_REPOSITORY)
    private readonly planning: WeddingPlanningRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly viewTokens: FileViewTokenService,
  ) {}

  async list(actor: WeddingActor, weddingId: string): Promise<DocumentsView> {
    const { ref } = await this.visible(actor, weddingId);
    const docs = await this.planning.listDocuments(weddingId);
    return {
      canUpload: canUploadDocument(actor, ref),
      canRequestSignatures: canRequestSignatures(actor, ref),
      canManage: canManageDocuments(actor, ref),
      documents: docs
        .filter((d) => this.canSee(actor, ref, d))
        .map((d) => this.view(actor, d)),
    };
  }

  async create(actor: WeddingActor, weddingId: string, input: DocumentInput) {
    const { wedding, ref } = await this.visible(actor, weddingId);
    if (!canUploadDocument(actor, ref))
      throw new WeddingForbiddenError('documents.write');
    const title = input.title.trim();
    if (!title) throw new WeddingInvalidError('Ponle título al documento.');
    // La finca solo sube documentos para ella y el organizador.
    const planner = canManageDocuments(actor, ref);
    // Quien no es organizador solo adjunta ficheros que haya subido él: si no,
    // con el id de cualquier fichero podría verlo a través del documento.
    const owner = planner ? undefined : actor.userId;
    if (!(await this.planning.fileExists(input.fileId, owner))) {
      throw new WeddingInvalidError('No encontramos el fichero subido.');
    }
    const requiresSignature = planner && !!input.requiresSignature;
    if (requiresSignature && !canRequestSignatures(actor, ref))
      throw new WeddingForbiddenError('documents.signatures');
    const signers = requiresSignature ? wedding.couple.map((c) => c.id) : [];
    if (requiresSignature && !signers.length) {
      throw new WeddingInvalidError(
        'Los novios aún no tienen acceso: invítalos antes de pedir la firma.',
      );
    }
    const doc = await this.planning.createDocument(
      weddingId,
      {
        kind: input.kind ?? 'OTHER',
        title,
        fileId: input.fileId,
        visibleToCouple: planner
          ? (input.visibleToCouple ?? true) || requiresSignature
          : false,
        visibleToVenue: planner ? (input.visibleToVenue ?? false) : true,
        requiresSignature,
        uploadedById: actor.userId,
      },
      signers,
    );
    return this.view(actor, doc);
  }

  async update(
    actor: WeddingActor,
    documentId: string,
    input: Partial<Omit<DocumentInput, 'fileId'>>,
  ) {
    const doc = await this.find(actor, documentId);
    if (!canManageDocuments(actor, docRef(doc)))
      throw new WeddingForbiddenError('documents.write');
    const data: Parameters<WeddingPlanningRepositoryPort['updateDocument']>[1] =
      {};
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title) throw new WeddingInvalidError('Ponle título al documento.');
      data.title = title;
    }
    if (input.kind !== undefined) data.kind = input.kind;
    if (input.visibleToCouple !== undefined)
      data.visibleToCouple = input.visibleToCouple;
    if (input.visibleToVenue !== undefined)
      data.visibleToVenue = input.visibleToVenue;
    if (input.requiresSignature && !doc.requiresSignature) {
      if (!canRequestSignatures(actor, docRef(doc)))
        throw new WeddingForbiddenError('documents.signatures');
      const wedding = (await this.weddings.findById(doc.weddingId))!;
      const signers = wedding.couple.map((c) => c.id);
      if (!signers.length) {
        throw new WeddingInvalidError(
          'Los novios aún no tienen acceso: invítalos antes de pedir la firma.',
        );
      }
      await this.planning.requestSignatures(documentId, signers);
      data.visibleToCouple = true;
    }
    return this.view(
      actor,
      await this.planning.updateDocument(documentId, data),
    );
  }

  async remove(actor: WeddingActor, documentId: string) {
    const doc = await this.find(actor, documentId);
    const own =
      doc.uploadedBy?.id === actor.userId &&
      !doc.signatures.some((s) => s.status === 'SIGNED');
    if (!canManageDocuments(actor, docRef(doc)) && !own)
      throw new WeddingForbiddenError('documents.write');
    await this.planning.deleteDocument(documentId);
  }

  /** URL de corta duración para ver el fichero (relativa a /v1). */
  async viewUrl(actor: WeddingActor, documentId: string): Promise<string> {
    const doc = await this.find(actor, documentId);
    return `/files/view?token=${this.viewTokens.issue(doc.file.id, 600)}`;
  }

  /**
   * Firma (o rechaza) el documento. Guarda como evidencia la IP, el
   * navegador y la huella SHA-256 del fichero que se firmó.
   */
  async sign(
    actor: WeddingActor,
    documentId: string,
    decision: 'SIGNED' | 'DECLINED',
    meta: { ip: string | null; userAgent: string | null },
  ) {
    const doc = await this.find(actor, documentId);
    const mine = doc.signatures.find((s) => s.user.id === actor.userId);
    if (!mine) throw new WeddingForbiddenError('documents.sign');
    if (mine.status !== 'PENDING') {
      throw new WeddingInvalidError(
        mine.status === 'SIGNED' ? 'Ya lo has firmado.' : 'Ya lo rechazaste.',
      );
    }
    const buffer = await this.storage.get(doc.file.storageKey);
    await this.planning.sign(documentId, actor.userId, {
      status: decision,
      ipAddress: meta.ip?.slice(0, 45) ?? null,
      userAgent: meta.userAgent?.slice(0, 500) ?? null,
      documentHash: createHash('sha256').update(buffer).digest('hex'),
    });
    return this.view(actor, (await this.planning.findDocument(documentId))!);
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private canSee(actor: WeddingActor, ref: WeddingRef, d: WeddingDocument) {
    return canSeeDocument(
      actor,
      ref,
      d,
      d.signatures.map((s) => s.user.id),
    );
  }

  private view(actor: WeddingActor, d: WeddingDocument): DocumentView {
    return {
      ...d,
      mySignature:
        d.signatures.find((s) => s.user.id === actor.userId)?.status ?? null,
      canManage:
        canManageDocuments(actor, docRef(d)) ||
        (d.uploadedBy?.id === actor.userId &&
          !d.signatures.some((s) => s.status === 'SIGNED')),
    };
  }

  private async find(actor: WeddingActor, documentId: string) {
    const doc = await this.planning.findDocument(documentId);
    if (!doc) throw new WeddingInvalidError('No existe ese documento.');
    const { ref } = await this.visible(actor, doc.weddingId);
    if (!this.canSee(actor, ref, doc))
      throw new WeddingInvalidError('No existe ese documento.');
    return doc;
  }

  private async visible(actor: WeddingActor, weddingId: string) {
    const wedding = await this.weddings.findById(weddingId);
    const ref: WeddingRef = {
      id: weddingId,
      venueId: wedding?.venue?.id ?? null,
    };
    if (!wedding || !canSeeWedding(actor, ref))
      throw new WeddingNotFoundError(weddingId);
    return { wedding: wedding, ref };
  }
}

/** Para los permisos del organizador basta la boda del documento. */
function docRef(d: { weddingId: string }): WeddingRef {
  return { id: d.weddingId, venueId: null };
}
