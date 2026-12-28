/* eslint-disable @typescript-eslint/require-await -- dobles de prueba con jest.fn */
import type { ConfigService } from '@nestjs/config';
import type { StoragePort } from '../../../storage/application/ports/storage.port';
import type { FileViewTokenService } from '../../../storage/infrastructure/http/file-view-token.service';
import {
  EMPTY_SETTINGS,
  type LegalKind,
  type LegalSettings,
} from '../../domain/services/legal';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type { WeddingGuestRepositoryPort } from '../ports/wedding-guest-repository.port';
import type {
  DataRequestRow,
  LegalDocumentRow,
  RetentionWedding,
  WeddingLegalRepositoryPort,
} from '../ports/wedding-legal-repository.port';
import type { WeddingRepositoryPort } from '../ports/wedding-repository.port';
import type { WeddingVenueRepositoryPort } from '../ports/wedding-venue-repository.port';
import type { AlbumEraser } from './album-eraser';
import { LegalUseCases } from './legal.use-cases';
import type { SiteEraser } from './site-eraser';

const NOW = new Date('2027-06-15T10:00:00Z');
const d = (day: string) => new Date(`${day}T00:00:00Z`);
const admin: WeddingActor = {
  userId: 'admin',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};
const couple: WeddingActor = {
  ...admin,
  userId: 'novia',
  planner: { read: false, write: false },
  coupleWeddingIds: ['w1'],
};
const FULL: LegalSettings = {
  ownerName: 'Bodas SL',
  taxId: 'B00000000',
  address: 'Calle Mayor 1',
  privacyEmail: 'privacidad@example.com',
  jurisdiction: 'Madrid',
  hosting: 'Bélgica',
  retentionDays: 30,
  retentionSince: d('2027-01-01'),
};
const who = {
  userId: 'novia',
  email: 'novia@example.com',
  ipAddress: null,
  userAgent: null,
};

const wedding = (over: Partial<RetentionWedding> = {}): RetentionWedding => ({
  id: 'w1',
  title: 'Lucía y Marcos',
  date: d('2027-05-01'),
  status: 'CELEBRATED',
  venueName: null,
  deletedAt: null,
  deletedReason: null,
  dataErasedAt: null,
  ...over,
});

const request = (over: Partial<DataRequestRow> = {}): DataRequestRow => ({
  id: 'r1',
  kind: 'ERASE',
  status: 'OPEN',
  name: 'Ana',
  email: 'ana@example.com',
  message: null,
  wedding: null,
  guestId: 'g1',
  dueDate: d('2027-07-01'),
  createdAt: NOW,
  resolvedAt: null,
  resolution: null,
  ...over,
});

function setup(
  opts: {
    settings?: LegalSettings;
    weddings?: RetentionWedding[];
    request?: DataRequestRow;
    taken?: string;
  } = {},
) {
  let settings = opts.settings ?? FULL;
  const docs: LegalDocumentRow[] = [];
  const accepted = new Set<string>();
  const live = () =>
    (['TERMS', 'PRIVACY'] as LegalKind[]).flatMap(
      (k) =>
        docs
          .filter((x) => x.kind === k && x.publishedAt)
          .sort((a, b) => b.version - a.version)[0] ?? [],
    );
  const legal = {
    settings: jest.fn(async () => settings),
    saveSettings: jest.fn(async (s: LegalSettings) => {
      settings = s;
    }),
    documents: jest.fn(async () =>
      [...docs].sort((a, b) => b.version - a.version),
    ),
    publish: jest.fn(
      async (x: {
        kind: LegalKind;
        version: number;
        source: string;
        text: string;
      }) => {
        docs.push({ ...x, id: `${x.kind}-${x.version}`, publishedAt: NOW });
      },
    ),
    pendingFor: jest.fn(async () => live().filter((x) => !accepted.has(x.id))),
    accept: jest.fn(async (ids: string[]) => {
      ids.forEach((id) => accepted.add(id));
    }),
    retentionWeddings: jest.fn(async () => opts.weddings ?? []),
    findTrashed: jest.fn(
      async (id: string) =>
        opts.weddings?.find((w) => w.id === id && w.deletedAt) ?? null,
    ),
    setDeleted: jest.fn(async () => undefined),
    eraseWedding: jest.fn(async () => undefined),
    unqueueUsedFiles: jest.fn(async () => undefined),
    purgeableFiles: jest.fn(async () => [
      { id: 'f1', storageKey: 'roto' },
      { id: 'f2', storageKey: 'bien' },
    ]),
    deleteFile: jest.fn(async () => undefined),
    deleteAssistantChats: jest.fn(async () => 0),
    findRequest: jest.fn(async () => opts.request ?? null),
    eraseGuest: jest.fn(async () => undefined),
    resolveRequest: jest.fn(async () => undefined),
  };
  const weddings = {
    findById: jest.fn(async () => ({
      id: 'w1',
      status: 'BOOKED',
      date: d('2027-09-01'),
      venue: { id: 'v1', name: 'Finca' },
    })),
    setVenueHold: jest.fn(async () => undefined),
  };
  const venues = {
    availabilityOn: jest.fn(
      async () => new Map([['v1', opts.taken ?? 'FREE']]),
    ),
  };
  const mailer = { send: jest.fn(async () => undefined) };
  const storage = {
    delete: jest.fn(async (key: string) => {
      if (key === 'roto') throw new Error('sin red');
    }),
  };
  const sites = { beforeErasing: jest.fn(async () => undefined) };
  const albums = {
    beforeDestroying: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
  };
  const uc = new LegalUseCases(
    legal as unknown as WeddingLegalRepositoryPort,
    weddings as unknown as WeddingRepositoryPort,
    venues as unknown as WeddingVenueRepositoryPort,
    {} as WeddingGuestRepositoryPort,
    mailer,
    storage as unknown as StoragePort,
    {} as FileViewTokenService,
    sites as unknown as SiteEraser,
    albums as unknown as AlbumEraser,
    { get: () => 'https://bodas.example' } as unknown as ConfigService,
  );
  return { uc, legal, albums, weddings, mailer, get: () => settings };
}

describe('LegalUseCases', () => {
  beforeEach(() => jest.useFakeTimers({ now: NOW }));
  afterEach(() => jest.useRealTimers());

  it('solo el administrador toca lo legal', async () => {
    const { uc } = setup();
    for (const p of [
      uc.overview(couple),
      uc.publish(couple, 'TERMS'),
      uc.trash(couple, 'w1', null),
      uc.exportWedding(couple, 'w1'),
    ])
      await expect(p).rejects.toMatchObject({ code: 'WEDDING_FORBIDDEN' });
  });

  it('no publica con datos del titular sin rellenar', async () => {
    const { uc, legal } = setup({ settings: EMPTY_SETTINGS });
    await expect(uc.publish(admin, 'TERMS')).rejects.toThrow(/Razón social/);
    expect(legal.publish).not.toHaveBeenCalled();
  });

  it('una versión nueva se vuelve a aceptar, y solo la que se ha visto', async () => {
    const { uc, get } = setup();
    await uc.publish(admin, 'TERMS');
    await expect(uc.publish(admin, 'TERMS')).rejects.toThrow(/No hay cambios/);
    expect((await uc.gate('novia')).pending.map((p) => p.id)).toEqual([
      'TERMS-1',
    ]);
    expect((await uc.accept(['TERMS-1'], who)).pending).toEqual([]);

    // Cambia un dato del texto: hay versión 2 por publicar y por aceptar.
    await uc.saveSettings(admin, { ...get(), ownerName: 'Otra SL' });
    await uc.publish(admin, 'TERMS');
    const again = await uc.accept(['TERMS-1'], who);
    expect(again.pending.map((p) => p.id)).toEqual(['TERMS-2']);
  });

  it('al activar o acortar el plazo se vuelve a contar el margen', async () => {
    const { uc, get } = setup();
    await uc.saveSettings(admin, { ...FULL, retentionDays: 90 }, NOW);
    expect(get().retentionSince).toEqual(FULL.retentionSince);
    await uc.saveSettings(admin, { ...FULL, retentionDays: 30 }, NOW);
    expect(get().retentionSince).toEqual(NOW);
    await expect(
      uc.saveSettings(admin, { ...FULL, retentionDays: 1 }),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
  });

  it('el repaso borra lo vencido y deja lo demás', async () => {
    const { uc, legal, albums } = setup({
      weddings: [
        wedding(),
        wedding({ id: 'reciente', date: d('2027-06-10') }),
        wedding({ id: 'papelera', deletedAt: d('2027-05-02') }),
      ],
    });
    await uc.runRetention(NOW);
    expect(legal.eraseWedding.mock.calls).toEqual([
      ['w1', { all: false, at: NOW }],
      ['papelera', { all: true, at: NOW }],
    ]);
    // Las fotos del álbum, solo de lo que se elimina entero.
    expect(albums.beforeDestroying.mock.calls).toEqual([['papelera']]);
    // El fichero que falla se queda en la cola; el otro se borra.
    expect(legal.deleteFile.mock.calls).toEqual([['f2']]);
    // Las conversaciones de todos los agentes de bodas, también las de la web.
    expect(legal.deleteAssistantChats).toHaveBeenCalledWith(
      expect.arrayContaining(['COUPLE', 'CATERER', 'PUBLIC']),
      expect.any(Date),
    );
  });

  it('sin plazo no se borra ninguna boda ni conversación', async () => {
    const { uc, legal } = setup({
      settings: { ...FULL, retentionDays: null },
      weddings: [wedding()],
    });
    await uc.runRetention(NOW);
    expect(legal.eraseWedding).not.toHaveBeenCalled();
    expect(legal.deleteAssistantChats).not.toHaveBeenCalled();
  });

  it('retirar libera la fecha y restaurar la vuelve a ocupar', async () => {
    const trashed = wedding({ deletedAt: NOW });
    const { uc, weddings } = setup({ weddings: [trashed] });
    await uc.trash(admin, 'w1', 'Prueba');
    expect(weddings.setVenueHold).toHaveBeenLastCalledWith('w1', null);
    await uc.restore(admin, 'w1');
    expect(weddings.setVenueHold).toHaveBeenLastCalledWith(
      'w1',
      expect.objectContaining({ venueId: 'v1', status: 'BOOKED' }),
    );
  });

  it('no restaura si la finca ya tiene otra boda ese día', async () => {
    const { uc, legal } = setup({
      weddings: [wedding({ deletedAt: NOW })],
      taken: 'BOOKED',
    });
    await expect(uc.restore(admin, 'w1')).rejects.toMatchObject({
      code: 'WEDDING_DATE_TAKEN',
    });
    expect(legal.setDeleted).toHaveBeenLastCalledWith(
      'w1',
      expect.objectContaining({ deletedAt: NOW }),
    );
  });

  it('si no se pueden borrar las fotos del álbum, la boda no se elimina', async () => {
    const { uc, legal, albums } = setup({
      weddings: [wedding({ deletedAt: NOW })],
    });
    albums.beforeDestroying.mockRejectedValueOnce(new Error('sin red'));
    await expect(uc.destroy(admin, 'w1')).rejects.toThrow('sin red');
    expect(legal.eraseWedding).not.toHaveBeenCalled();
    await uc.destroy(admin, 'w1');
    expect(legal.eraseWedding).toHaveBeenCalledTimes(1);
  });

  it('solo se elimina del todo lo que está en la papelera', async () => {
    const { uc, legal } = setup({ weddings: [wedding()] });
    await expect(uc.destroy(admin, 'w1')).rejects.toMatchObject({
      code: 'WEDDING_NOT_FOUND',
    });
    expect(legal.eraseWedding).not.toHaveBeenCalled();
  });

  it('borra a quien lo pide y le avisa; si el email falla, queda apuntado', async () => {
    const { uc, legal, mailer } = setup({ request: request() });
    mailer.send.mockRejectedValueOnce(new Error('sin correo'));
    await expect(uc.eraseFromRequest(admin, 'r1')).resolves.toEqual({
      notified: false,
    });
    expect(legal.eraseGuest).toHaveBeenCalledWith('g1');
    expect(legal.resolveRequest).toHaveBeenCalledWith(
      'r1',
      expect.objectContaining({
        status: 'DONE',
        resolution: 'Datos borrados, sin aviso por email',
      }),
    );
  });

  it('no borra desde una petición de otro tipo o ya resuelta', async () => {
    for (const r of [
      request({ kind: 'ACCESS' }),
      request({ status: 'DONE' }),
    ]) {
      const { uc, legal } = setup({ request: r });
      await expect(uc.eraseFromRequest(admin, 'r1')).rejects.toMatchObject({
        code: 'WEDDING_INVALID',
      });
      expect(legal.eraseGuest).not.toHaveBeenCalled();
    }
  });
});
