import { Inject, Injectable, Logger } from '@nestjs/common';
import { ChatWithAgentUseCase } from '../../../agents/application/use-cases/chat.use-case';
import {
  STORAGE_PORT,
  type StoragePort,
} from '../../../storage/application/ports/storage.port';
import {
  STORED_FILE_REPOSITORY,
  type StoredFileRepositoryPort,
} from '../../../storage/application/ports/stored-file-repository.port';
import { FileViewTokenService } from '../../../storage/infrastructure/http/file-view-token.service';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
} from '../../domain/errors/wedding.errors';
import {
  isCouple,
  MAX_COUPLE_QUOTES,
} from '../../domain/services/couple-budget';
import {
  MAX_READING_FILE,
  MAX_READINGS_DAY,
  MAX_READINGS_OPEN,
  parseReading,
  QUOTE_READER_AGENT,
  quoteFromDetails,
  READING_ATTEMPTS,
  READING_SCHEMA,
  READING_STUCK_MS,
  READING_TYPES,
  readingRequest,
  type QuoteDetails,
} from '../../domain/services/quote-details';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import {
  WEDDING_FINANCE_REPOSITORY,
  type BudgetItem,
  type WeddingFinanceRepositoryPort,
} from '../ports/wedding-finance-repository.port';
import {
  WEDDING_LEGAL_REPOSITORY,
  type WeddingLegalRepositoryPort,
} from '../ports/wedding-legal-repository.port';
import {
  WEDDING_QUOTE_READING_REPOSITORY,
  type QuoteReading,
  type ReadingResult,
  type WeddingQuoteReadingRepositoryPort,
} from '../ports/wedding-quote-reading-repository.port';
import { NoticesUseCases } from './notices.use-cases';

const DAY_MS = 24 * 3600_000;
/** Si acaban de mirar la lista, ya lo están viendo: no hace falta avisar. */
const WATCHING_MS = 15_000;

/**
 * Los presupuestos en PDF o foto que sube la pareja: una IA los lee, la pareja
 * los revisa y entonces se guardan como una opción más del gasto.
 */
@Injectable()
export class QuoteReadingUseCases {
  private readonly logger = new Logger(QuoteReadingUseCases.name);
  /** De uno en uno: un PDF ocupa mucha memoria. */
  private busy = false;
  private readonly watched = new Map<string, number>();

  constructor(
    @Inject(WEDDING_QUOTE_READING_REPOSITORY)
    private readonly readings: WeddingQuoteReadingRepositoryPort,
    @Inject(WEDDING_FINANCE_REPOSITORY)
    private readonly finance: WeddingFinanceRepositoryPort,
    @Inject(WEDDING_LEGAL_REPOSITORY)
    private readonly legal: WeddingLegalRepositoryPort,
    @Inject(STORED_FILE_REPOSITORY)
    private readonly files: StoredFileRepositoryPort,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly agents: ChatWithAgentUseCase,
    private readonly notices: NoticesUseCases,
    private readonly viewTokens: FileViewTokenService,
  ) {}

  ready(): Promise<boolean> {
    return this.agents.isReady(QUOTE_READER_AGENT);
  }

  async list(actor: WeddingActor, itemId: string, now = new Date()) {
    const item = await this.item(actor, itemId);
    this.watched.set(item.id, now.getTime());
    return this.readings.list(item.id);
  }

  async add(
    actor: WeddingActor,
    itemId: string,
    fileIds: string[],
    now = new Date(),
  ): Promise<QuoteReading[]> {
    const item = await this.item(actor, itemId);
    if (!(await this.ready()))
      throw new WeddingInvalidError(
        'Ahora no podemos leer presupuestos. Apuntadlo a mano.',
      );
    const ids = [...new Set(fileIds)];
    for (const id of ids) await this.assertFile(actor, id);
    const [open, today] = await Promise.all([
      this.readings.list(item.id),
      this.readings.countSince(
        item.weddingId,
        new Date(now.getTime() - DAY_MS),
      ),
    ]);
    if (open.length + ids.length > MAX_READINGS_OPEN)
      throw new WeddingInvalidError(
        'Revisad los que ya están leídos antes de subir más.',
      );
    if (today + ids.length > MAX_READINGS_DAY)
      throw new WeddingInvalidError(
        'Hoy ya habéis subido muchos. Mañana podréis subir más.',
      );
    await this.readings.create(item.id, actor.userId, ids);
    return this.list(actor, itemId, now);
  }

  /**
   * Lee uno, si no hay otro a medias. Lo pide la app mientras espera: en el
   * servidor no hay trabajo de fondo fiable cuando nadie lo usa.
   */
  async read(actor: WeddingActor, id: string): Promise<QuoteReading[]> {
    const r = await this.reading(actor, id);
    if (r.status === 'FAILED') await this.readings.reset(id);
    if (r.status !== 'READ') await this.process(id);
    return this.list(actor, r.item.id);
  }

  /** Los que se quedaron a medias, y limpiar los ya cerrados. */
  async tick(now = new Date()): Promise<void> {
    for (const fileId of await this.readings.purge(
      new Date(now.getTime() - 2 * DAY_MS),
    ))
      await this.legal.queueFile(fileId);
    const stuck = () => new Date(Date.now() - READING_STUCK_MS);
    for (
      let id = await this.readings.next(stuck());
      id && !this.busy && (await this.ready());
      id = await this.readings.next(stuck())
    )
      await this.process(id);
  }

  async fileUrl(actor: WeddingActor, id: string): Promise<string> {
    const r = await this.reading(actor, id);
    return `/files/view?token=${this.viewTokens.issue(r.file.id, 600)}`;
  }

  async remove(actor: WeddingActor, id: string): Promise<void> {
    await this.reading(actor, id);
    await this.readings.close(id);
  }

  /** Ya revisado: pasa a ser una opción del gasto. */
  async save(
    actor: WeddingActor,
    id: string,
    details: QuoteDetails,
  ): Promise<{ quoteId: string }> {
    const r = await this.reading(actor, id);
    const item = await this.item(actor, r.item.id);
    if (item.quotes.filter((q) => q.byCouple).length >= MAX_COUPLE_QUOTES)
      throw new WeddingInvalidError('Ya tenéis demasiadas opciones aquí.');
    const data = this.quoteOf(details);
    // Desde los dos móviles a la vez, solo una.
    if (!(await this.readings.close(id))) throw gone();
    const q = await this.finance.createQuote(item.id, {
      ...data,
      supplierId: null,
      status: 'RECEIVED',
      validUntil: null,
      fileId: r.file.id,
      covers: [],
      byCouple: true,
    });
    return { quoteId: q.id };
  }

  /** Corregir después lo leído, o decir qué quieren de esa opción. */
  async change(
    actor: WeddingActor,
    quoteId: string,
    details: QuoteDetails,
  ): Promise<void> {
    const q = await this.finance.findQuote(quoteId);
    if (!q || !isCouple(actor, q.weddingId))
      throw new WeddingInvalidError('Esa opción ya no existe.');
    if (!q.byCouple || !q.details)
      throw new WeddingForbiddenError('budget.write');
    await this.finance.updateQuote(quoteId, this.quoteOf(details));
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private quoteOf(details: QuoteDetails) {
    const data = quoteFromDetails(details);
    if (typeof data === 'string') throw new WeddingInvalidError(data);
    return { ...data, details };
  }

  private async process(id: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const now = new Date();
      const stuck = new Date(now.getTime() - READING_STUCK_MS);
      if (!(await this.readings.claim(id, now, stuck))) return;
      const r = await this.readings.find(id);
      if (!r) return;
      await this.readings.finish(id, await this.extract(r));
      await this.tell(r);
    } finally {
      this.busy = false;
    }
  }

  private async extract(r: QuoteReading): Promise<ReadingResult> {
    try {
      const item = await this.finance.findBudgetItem(r.item.id);
      const raw = await this.agents.extract({
        agentCode: QUOTE_READER_AGENT,
        userId: r.userId,
        message: readingRequest(r.item.name, extraNames(item)),
        file: {
          name: r.file.originalName,
          mimeType: r.file.mimeType,
          data: await this.storage.get(r.file.storageKey),
        },
        schema: READING_SCHEMA,
      });
      const read = parseReading(raw);
      return 'problem' in read
        ? { status: 'FAILED', problem: read.problem }
        : { status: 'READ', details: read.details };
    } catch (e) {
      this.logger.warn(`No se pudo leer el presupuesto ${r.id}: ${String(e)}`);
      return r.attempts < READING_ATTEMPTS
        ? { status: 'QUEUED' }
        : { status: 'FAILED', problem: 'ERROR' };
    }
  }

  /** Avisa cuando ya no queda ninguno por leer, si no lo están mirando. */
  private async tell({ item }: QuoteReading): Promise<void> {
    const all = await this.readings.list(item.id);
    if (all.some((r) => r.status === 'QUEUED' || r.status === 'READING'))
      return;
    const seen = this.watched.get(item.id) ?? 0;
    this.watched.delete(item.id);
    if (all.length && Date.now() - seen > WATCHING_MS)
      await this.notices.quotesRead(item);
  }

  private async item(actor: WeddingActor, itemId: string): Promise<BudgetItem> {
    const item = await this.finance.findBudgetItem(itemId);
    if (!item || !isCouple(actor, item.weddingId))
      throw new WeddingInvalidError('Ese gasto ya no existe.');
    return item;
  }

  private async reading(actor: WeddingActor, id: string) {
    const r = await this.readings.find(id);
    if (!r || !isCouple(actor, r.item.weddingId)) throw gone();
    return r;
  }

  private async assertFile(actor: WeddingActor, id: string): Promise<void> {
    const file = await this.files.findById(id);
    if (
      !file ||
      file.deletedAt ||
      file.status !== 'READY' ||
      file.ownerUserId !== actor.userId
    )
      throw new WeddingInvalidError('No encontramos el fichero subido.');
    if (!READING_TYPES.includes(file.mimeType))
      throw new WeddingInvalidError('Solo leemos PDF y fotos.');
    if (file.sizeBytes > MAX_READING_FILE)
      throw new WeddingInvalidError(
        `«${file.originalName}» pesa demasiado: el máximo son 15 MB.`,
      );
  }
}

const gone = () =>
  new WeddingInvalidError('Este presupuesto ya está guardado o quitado.');

const extraNames = (item: BudgetItem | null) => [
  ...new Set(
    (item?.quotes ?? []).flatMap(
      (q) => q.details?.extras.map((x) => x.name) ?? [],
    ),
  ),
];
