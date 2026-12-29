/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/unbound-method, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument -- dobles de prueba con jest.fn */
import type { MagicLinkUseCase } from '../../../iam/application/use-cases/magic-link.use-case';
import { User } from '../../../iam/domain/entities/user.entity';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  WeddingCreateData,
  WeddingDetail,
  WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import type {
  DayAvailability,
  WeddingVenueRepositoryPort,
} from '../ports/wedding-venue-repository.port';
import type { WeddingTeamRepositoryPort } from '../ports/wedding-team-repository.port';
import type { HistoryUseCases } from './history.use-cases';
import type { NoticesUseCases } from './notices.use-cases';
import type { WeddingOfferRepositoryPort } from '../ports/wedding-offer-repository.port';
import type { WeddingCatererRepositoryPort } from '../ports/wedding-caterer-repository.port';
import type { WeddingActorResolver } from './wedding-actor.resolver';
import {
  WeddingsUseCases,
  type CreateWeddingInput,
} from './weddings.use-cases';

const VENUE = '11111111-1111-4111-8111-111111111111';
const OTHER_VENUE = '22222222-2222-4222-8222-222222222222';
const DATE = new Date('2027-05-08T00:00:00.000Z');

const planner: WeddingActor = {
  userId: 'admin',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};

function user(id: string, email: string, type: 'APP' | 'BACKOFFICE' = 'APP') {
  const now = new Date();
  return new User(id, email, null, null, null, type, true, null, now, now);
}

/** Repositorio en memoria con lo justo para las reglas de los casos de uso. */
function setup(opts: { taken?: Map<string, DayAvailability> } = {}) {
  const rows = new Map<string, WeddingDetail>();
  const holds = new Map<
    string,
    { status: 'HOLD' | 'BOOKED'; holdUntil: Date | null }
  >();
  let n = 0;
  const detail = (
    id: string,
    d: WeddingCreateData,
    couple: string[],
  ): WeddingDetail => ({
    id,
    title: d.title,
    partnerAName: d.partnerAName,
    partnerBName: d.partnerBName,
    date: d.date,
    status: d.status,
    venue: d.venueId ? { id: d.venueId, name: 'Finca', city: null } : null,
    coordinator: null,
    estimatedGuests: d.estimatedGuests,
    guestsTotal: 0,
    guestsAttending: 0,
    budgetTargetCents: d.budgetTargetCents,
    tasksTotal: 0,
    tasksDone: 0,
    tasksLate: 0,
    createdAt: new Date(),
    contactEmail: d.contactEmail,
    contactPhone: d.contactPhone,
    partnerALastName: d.partnerALastName,
    partnerBLastName: d.partnerBLastName,
    partnerBEmail: d.partnerBEmail,
    partnerBPhone: d.partnerBPhone,
    leadSource: d.leadSource,
    notes: d.notes,
    rsvpDeadline: null,
    publicSlug: null,
    pack: d.packId
      ? { id: d.packId, name: 'Premium', priceCents: 550000 }
      : null,
    caterer: null,
    couple: couple.map((c) => ({
      id: c,
      email: `${c}@x.es`,
      firstName: null,
      lastName: null,
      lastLoginAt: null,
    })),
    guestsDeclined: 0,
    guestsPending: 0,
    spaceBookings: [],
    venueHold: null,
    dataErasedAt: null,
    updatedAt: new Date(),
  });
  const weddings = {
    create: jest.fn(async (d: WeddingCreateData, extra) => {
      const id = `w${++n}`;
      rows.set(id, detail(id, d, extra.coupleUserIds));
      if (extra.hold) holds.set(id, extra.hold);
      return id;
    }),
    findById: jest.fn(async (id: string) => {
      const row = rows.get(id);
      return row ? { ...row, venueHold: holds.get(id) ?? null } : null;
    }),
    update: jest.fn(async (id: string, patch: Partial<WeddingCreateData>) => {
      const row = rows.get(id)!;
      rows.set(id, {
        ...row,
        ...patch,
        venue:
          patch.venueId !== undefined
            ? patch.venueId
              ? { id: patch.venueId, name: 'Finca', city: null }
              : null
            : row.venue,
      });
    }),
    setVenueHold: jest.fn(async (id: string, hold) => {
      if (hold)
        holds.set(id, { status: hold.status, holdUntil: hold.holdUntil });
      else holds.delete(id);
    }),
    addCouple: jest.fn(),
    removeCouple: jest.fn(),
    packExists: jest.fn(async () => true),
    isPlanner: jest.fn(async () => true),
    coupleWeddingIdsOf: jest.fn(async () => []),
  } as unknown as WeddingRepositoryPort;
  const venues = {
    findById: jest.fn(async (id: string) => ({ id, isActive: true })),
    availabilityOn: jest.fn(async () => opts.taken ?? new Map()),
  } as unknown as WeddingVenueRepositoryPort;
  const created: User[] = [];
  const actors = {
    findOrCreateUser: jest.fn(async (i: { email: string }) => {
      const u = user(`u${created.length + 1}`, i.email);
      created.push(u);
      return u;
    }),
    findUser: jest.fn(
      async (id: string) => created.find((u) => u.id === id) ?? null,
    ),
  } as unknown as WeddingActorResolver;
  const magicLink = { send: jest.fn(async () => 'https://app/acceso?token=x') };
  const team = {
    addToWedding: jest.fn(async () => undefined),
  } as unknown as WeddingTeamRepositoryPort;
  const record = jest.fn<Promise<void>, Parameters<HistoryUseCases['record']>>(
    async () => undefined,
  );
  const venueChanged = jest.fn(async () => undefined);
  const catererAssigned = jest.fn(async () => undefined);
  const caterers = {
    find: jest.fn(async (id: string) => ({
      id,
      name: 'Catering',
      isActive: id !== 'cerrado',
      isCatering: id !== 'flores',
    })),
    clearReceipts: jest.fn(async () => undefined),
  };
  const offers = {
    find: jest.fn(),
    savedIn: jest.fn().mockResolvedValue(null),
    dateStatus: jest.fn().mockResolvedValue('FREE'),
  };
  const uc = new WeddingsUseCases(
    weddings,
    venues,
    actors,
    magicLink as unknown as MagicLinkUseCase,
    team,
    { record } as unknown as HistoryUseCases,
    { venueChanged, catererAssigned } as unknown as NoticesUseCases,
    caterers as unknown as WeddingCatererRepositoryPort,
    offers as unknown as WeddingOfferRepositoryPort,
  );
  return {
    offers,
    caterers,
    record,
    venueChanged,
    catererAssigned,
    uc,
    weddings,
    venues,
    actors,
    magicLink,
    holds,
    team,
  };
}

const base: CreateWeddingInput = {
  partnerAName: ' Lucía ',
  partnerBName: 'Marcos',
  contactEmail: 'Lucia@Correo.es',
  contactPhone: null,
  leadSource: 'Instagram',
  date: DATE,
  estimatedGuests: 180,
  venueId: VENUE,
  packId: null,
  budgetTargetCents: 4_850_000,
  coordinatorId: null,
  notes: null,
  inviteCouple: false,
  requestVenueHold: false,
};

describe('WeddingsUseCases', () => {
  it('crea la boda con título "A & B" y en estado INQUIRY', async () => {
    const { uc } = setup();
    const w = await uc.create(planner, base);
    expect(w.title).toBe('Lucía & Marcos');
    expect(w.status).toBe('INQUIRY');
    expect(w.contactEmail).toBe('lucia@correo.es');
  });

  it('pide la fecha a la finca como pre-reserva de 14 días', async () => {
    const { uc } = setup();
    const w = await uc.create(planner, { ...base, requestVenueHold: true });
    expect(w.venueHold?.status).toBe('HOLD');
    const days = (w.venueHold!.holdUntil!.getTime() - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(14);
  });

  describe('desde un presupuesto firmado', () => {
    const offer = {
      venueId: VENUE,
      date: DATE.toISOString().slice(0, 10),
      status: 'SIGNED',
      asksSignature: true,
      interestedAt: null,
      acceptedAt: null,
      declinedAt: null,
      toldAt: new Date(),
      weddingId: null,
    };
    const create = (over: object, input: Partial<CreateWeddingInput> = {}) => {
      const t = setup({ taken: new Map([[VENUE, 'BOOKED']]) });
      t.offers.find.mockResolvedValue({ ...offer, ...over });
      const done = t.uc.create(planner, {
        ...base,
        requestVenueHold: true,
        offerId: 'o1',
        ...input,
      });
      return { ...t, done };
    };

    it('hereda la fecha que ya reservó la firma, sin pedir otra', async () => {
      const t = create({});
      await t.done;
      expect(t.weddings.create).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ offerId: 'o1', hold: null }),
      );
    });

    it('no vale sin firmar, ya usado, ni para otro día', async () => {
      await expect(create({ status: 'SENT' }).done).rejects.toThrow(/firmado/);
      await expect(create({ weddingId: 'w9' }).done).rejects.toThrow(/ya está/);
      await expect(create({}, { date: null }).done).rejects.toThrow(/fecha/);
    });

    describe('sin pedirles firma', () => {
      const unsigned = { status: 'SENT', asksSignature: false };
      const interested = { ...unsigned, interestedAt: new Date() };

      it('vale si les interesa, y pide la fecha a la finca', async () => {
        const t = create(interested);
        await t.done;
        const [, extra] = jest.mocked(t.weddings.create).mock
          .calls[0] as unknown as [
          unknown,
          { offerId: string; hold: { status: string } },
        ];
        expect(extra.offerId).toBe('o1');
        expect(extra.hold.status).toBe('HOLD');
      });

      it('no vale si aún no han contestado', () =>
        expect(create(unsigned).done).rejects.toThrow(/le interesa/));

      it('si ya lo guardaron en su cuenta, completa esa boda', async () => {
        const t = setup();
        t.offers.find.mockResolvedValue({
          ...offer,
          ...unsigned,
          acceptedAt: new Date(),
        });
        t.offers.savedIn.mockResolvedValue({ weddingId: 'suya', quoteId: 'q' });
        jest
          .mocked(t.weddings.findById)
          .mockResolvedValueOnce({ id: 'suya', venue: null } as never);
        await t.uc.create(planner, { ...base, offerId: 'o1' });
        expect(t.weddings.create).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({ joinWeddingId: 'suya' }),
        );
      });

      it('no pisa una fecha que ya se ha ocupado', async () => {
        const t = setup();
        t.offers.find.mockResolvedValue({ ...offer, ...interested });
        t.offers.dateStatus.mockResolvedValue('BOOKED');
        await expect(
          t.uc.create(planner, { ...base, offerId: 'o1' }),
        ).rejects.toMatchObject({ code: 'WEDDING_DATE_TAKEN' });
      });
    });
  });

  it('no deja coger una fecha ocupada en la finca', async () => {
    const { uc, weddings } = setup({ taken: new Map([[VENUE, 'BOOKED']]) });
    await expect(uc.create(planner, base)).rejects.toMatchObject({
      code: 'WEDDING_DATE_TAKEN',
    });
    expect(weddings.create).not.toHaveBeenCalled();
  });

  it('una fecha ocupada en otra finca no molesta', async () => {
    const { uc } = setup({ taken: new Map([[OTHER_VENUE, 'BOOKED']]) });
    await expect(uc.create(planner, base)).resolves.toBeDefined();
  });

  it('invita a la pareja: crea su cuenta de la app, la vincula y le manda el enlace', async () => {
    const { uc, actors, magicLink, weddings } = setup();
    await uc.create(planner, { ...base, inviteCouple: true });
    expect(actors.findOrCreateUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'Lucia@Correo.es', userType: 'APP' }),
    );
    expect(weddings.create).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ coupleUserIds: ['u1'] }),
    );
    expect(magicLink.send).toHaveBeenCalledTimes(1);
  });

  it('con el email de los dos, invita a cada uno con el suyo', async () => {
    const { uc, actors, magicLink } = setup();
    const w = await uc.create(planner, {
      ...base,
      partnerBLastName: ' Ruiz ',
      partnerBEmail: 'Marcos@Correo.es',
      inviteCouple: true,
    });
    expect(w).toMatchObject({
      partnerBLastName: 'Ruiz',
      partnerBEmail: 'marcos@correo.es',
    });
    expect(actors.findOrCreateUser).toHaveBeenCalledTimes(2);
    expect(actors.findOrCreateUser).toHaveBeenLastCalledWith({
      email: 'Marcos@Correo.es',
      userType: 'APP',
      firstName: base.partnerBName,
      lastName: 'Ruiz',
    });
    expect(magicLink.send).toHaveBeenCalledTimes(2);
    await uc.inviteCouple(planner, w.id, 'marcos@correo.es');
    expect(magicLink.send).toHaveBeenCalledTimes(3);
  });

  it('borrar el email de la persona 2 lo deja vacío', async () => {
    const { uc, weddings } = setup();
    const w = await uc.create(planner, { ...base, partnerBEmail: 'm@x.es' });
    await uc.update(planner, w.id, { partnerBPhone: '600' });
    expect(weddings.update).toHaveBeenLastCalledWith(
      w.id,
      expect.objectContaining({
        partnerBPhone: '600',
        partnerBEmail: undefined,
      }),
    );
    await uc.update(planner, w.id, { partnerBEmail: null });
    expect(weddings.update).toHaveBeenLastCalledWith(
      w.id,
      expect.objectContaining({ partnerBEmail: null }),
    );
  });

  describe('un novio invita a su pareja', () => {
    const couple = (id: string): WeddingActor => ({
      userId: 'u1',
      planner: { read: false, write: false },
      venues: [],
      coupleWeddingIds: [id],
    });
    async function wedding() {
      const s = setup();
      const w = await s.uc.create(planner, { ...base, inviteCouple: true });
      s.magicLink.send.mockClear();
      return { ...s, id: w.id };
    }

    it('le da acceso y le manda su enlace', async () => {
      const { uc, id, weddings, magicLink } = await wedding();
      await uc.invitePartner(couple(id), id, 'Hugo@Correo.es');
      expect(weddings.addCouple).toHaveBeenCalledTimes(1);
      expect(magicLink.send).toHaveBeenCalledTimes(1);
    });

    it('no puede en una boda que no es la suya', async () => {
      const { uc, id, weddings } = await wedding();
      await expect(
        uc.invitePartner(couple('otra'), id, 'hugo@correo.es'),
      ).rejects.toMatchObject({ code: 'WEDDING_FORBIDDEN' });
      expect(weddings.addCouple).not.toHaveBeenCalled();
    });

    it('no mete a quien ya está en otra boda', async () => {
      const { uc, id, weddings, magicLink } = await wedding();
      jest.mocked(weddings.coupleWeddingIdsOf).mockResolvedValue(['otra']);
      await expect(
        uc.invitePartner(couple(id), id, 'hugo@correo.es'),
      ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
      expect(weddings.addCouple).not.toHaveBeenCalled();
      expect(magicLink.send).not.toHaveBeenCalled();
    });

    it.each([
      [null, true],
      [new Date(), false],
    ])(
      'cambia el email solo si la otra persona no ha entrado (%s)',
      async (lastLoginAt, ok) => {
        const { uc, id, weddings } = await wedding();
        const w = (await weddings.findById(id))!;
        jest.mocked(weddings.findById).mockResolvedValue({
          ...w,
          couple: [w.couple[0], { ...w.couple[0], id: 'mal', lastLoginAt }],
        });
        const run = uc.invitePartner(couple(id), id, 'bien@correo.es');
        if (ok) {
          await run;
          expect(weddings.removeCouple).toHaveBeenCalledWith(id, 'mal');
        } else {
          await expect(run).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
          expect(weddings.removeCouple).not.toHaveBeenCalled();
        }
      },
    );
  });

  it('para invitar a la pareja hace falta su email', async () => {
    const { uc } = setup();
    await expect(
      uc.create(planner, { ...base, contactEmail: null, inviteCouple: true }),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
  });

  it('solo el organizador con escritura da de alta bodas', async () => {
    const { uc } = setup();
    const reader = { ...planner, planner: { read: true, write: false } };
    await expect(uc.create(reader, base)).rejects.toMatchObject({
      code: 'WEDDING_FORBIDDEN',
    });
  });

  it('confirmar la boda confirma la reserva de la fecha; cancelarla la libera', async () => {
    const { uc } = setup();
    const w = await uc.create(planner, { ...base, requestVenueHold: true });
    const booked = await uc.update(planner, w.id, { status: 'BOOKED' });
    expect(booked.venueHold).toEqual({ status: 'BOOKED', holdUntil: null });
    const cancelled = await uc.update(planner, w.id, { status: 'CANCELLED' });
    expect(cancelled.venueHold).toBeNull();
  });

  it('cambiar la fecha comprueba la disponibilidad sin contar la propia boda', async () => {
    const { uc, venues } = setup();
    const w = await uc.create(planner, base);
    const next = new Date('2027-06-12T00:00:00.000Z');
    await uc.update(planner, w.id, { date: next });
    expect(venues.availabilityOn).toHaveBeenLastCalledWith(next, w.id);
  });

  it('la finca ve la boda sin importes; los novios y el organizador sí', async () => {
    const { uc } = setup();
    const w = await uc.create(planner, { ...base, packId: 'pack' });
    const venueStaff: WeddingActor = {
      userId: 'f',
      planner: { read: false, write: false },
      venues: [{ venueId: VENUE, role: 'STAFF' }],
      coupleWeddingIds: [],
    };
    const seen = await uc.get(venueStaff, w.id);
    expect(seen.budgetTargetCents).toBeNull();
    expect(seen.pack).toBeNull();
    const couple: WeddingActor = {
      ...venueStaff,
      venues: [],
      coupleWeddingIds: [w.id],
    };
    expect((await uc.get(couple, w.id)).budgetTargetCents).toBe(4_850_000);
  });

  it('apunta en el historial la fecha y el estado, pero ni importes ni contactos', async () => {
    const { uc, record, venueChanged } = setup();
    const w = await uc.create(planner, base);
    record.mockClear();
    await uc.update(planner, w.id, {
      status: 'BOOKED',
      date: new Date('2027-06-12T00:00:00.000Z'),
      contactEmail: 'nuevo@correo.es',
      budgetTargetCents: 1_234_500,
    });
    const entries = record.mock.calls[0][2];
    expect(entries.map((e) => [e.before, e.after])).toEqual([
      ['8 de mayo de 2027', '12 de junio de 2027'],
      ['Solicitud', 'Confirmada'],
      [undefined, undefined],
    ]);
    expect(JSON.stringify(entries)).not.toMatch(/nuevo@|12345|1234500/);
    expect(venueChanged).not.toHaveBeenCalled();
  });

  it('una finca no ve las bodas de otras fincas', async () => {
    const { uc } = setup();
    const w = await uc.create(planner, base);
    const otherVenue: WeddingActor = {
      userId: 'f',
      planner: { read: false, write: false },
      venues: [{ venueId: OTHER_VENUE, role: 'MANAGER' }],
      coupleWeddingIds: [],
    };
    await expect(uc.get(otherVenue, w.id)).rejects.toMatchObject({
      code: 'WEDDING_NOT_FOUND',
    });
  });

  it('asigna un catering y olvida lo que vio el anterior', async () => {
    const { uc, weddings, caterers, catererAssigned, record } = setup();
    const w = await uc.create(planner, base);
    await uc.update(planner, w.id, { catererId: 'sabores' });
    expect(weddings.update).toHaveBeenLastCalledWith(
      w.id,
      expect.objectContaining({ catererId: 'sabores' }),
    );
    expect(caterers.clearReceipts).toHaveBeenCalledWith(w.id);
    expect(catererAssigned).toHaveBeenCalledWith(w.id);
    expect(record).toHaveBeenCalled();
  });

  it('sin cambiar de catering no borra lo que ya ha visto', async () => {
    const { uc, caterers } = setup();
    const w = await uc.create(planner, base);
    await uc.update(planner, w.id, { catererId: null, notes: 'x' });
    expect(caterers.clearReceipts).not.toHaveBeenCalled();
  });

  it('el catering tiene que ser de esa categoría y estar activo', async () => {
    const { uc } = setup();
    const w = await uc.create(planner, base);
    await expect(
      uc.update(planner, w.id, { catererId: 'flores' }),
    ).rejects.toThrow('no es de catering');
    await expect(
      uc.update(planner, w.id, { catererId: 'cerrado' }),
    ).rejects.toThrow('desactivado');
  });
});
