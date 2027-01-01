/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/unbound-method -- dobles de prueba con jest.fn */
import type { ConfigService } from '@nestjs/config';
import type { MailerPort } from '../../../mailer/application/ports/mailer.port';
import {
  answersVersion,
  rsvpOpen,
  whatsappNumber,
} from '../../domain/services/guests';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  GuestGroup,
  WeddingGuestRepositoryPort,
} from '../ports/wedding-guest-repository.port';
import type {
  WeddingDetail,
  WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import type { HistoryUseCases } from './history.use-cases';
import type { MusicRequests } from './music-requests';
import type { NoticesUseCases } from './notices.use-cases';
import type { DeliveriesUseCases } from './deliveries.use-cases';
import type { GuestPortalUseCases } from './guest-portal.use-cases';
import { GuestsUseCases } from './guests.use-cases';
import { RsvpUseCases, type RsvpSubmitInput } from './rsvp.use-cases';

const WEDDING = 'w1';

const planner: WeddingActor = {
  userId: 'admin',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};
const couple: WeddingActor = {
  userId: 'novia',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: [WEDDING],
};
const venueStaff: WeddingActor = {
  userId: 'finca',
  planner: { read: false, write: false },
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
  coupleWeddingIds: [],
};

function wedding(over: Partial<WeddingDetail> = {}): WeddingDetail {
  return {
    id: WEDDING,
    title: 'Lucía & Marcos',
    partnerAName: 'Lucía',
    partnerBName: 'Marcos',
    date: new Date('2027-12-12T00:00:00Z'),
    status: 'BOOKED',
    venue: { id: 'v1', name: 'Finca El Olivar', city: 'Toledo' },
    rsvpDeadline: null,
    ...over,
  } as WeddingDetail;
}

function group(over: Partial<GuestGroup> = {}): GuestGroup {
  return {
    id: 'g1',
    weddingId: WEDDING,
    name: 'Familia García',
    side: 'BOTH',
    rsvpToken: 'tok',
    contactName: null,
    contactEmail: 'garcia@example.com',
    contactPhone: '600 111 222',
    allowedPlusOnes: 1,
    respondedAt: null,
    responseNote: null,
    healthConsentAt: null,
    detailsSentAt: null,
    createdAt: new Date(),
    guests: [guest('a', 'Ana'), guest('b', 'Pedro')],
    lastInvitation: null,
    invitationsSent: 0,
    ...over,
  };
}

function guest(id: string, firstName: string) {
  return {
    id,
    groupId: 'g1',
    firstName,
    lastName: 'García',
    email: 'x@example.com',
    phone: '600',
    ageGroup: 'ADULT' as const,
    isPlusOne: false,
    rsvpStatus: 'PENDING' as const,
    respondedAt: null,
    dietaryNotes: null,
    diet: null,
    isPregnant: false,
    severeAllergy: false,
    healthNotedAt: null,
    needsBus: false,
    notes: null,
    allergens: [],
    menuId: null,
    tableId: null,
    seatNumber: null,
  };
}

function setup(w = wedding(), groups = [group()]) {
  const repo = {
    listGroups: jest.fn(async () => groups),
    findGroup: jest.fn(
      async (id: string) => groups.find((g) => g.id === id) ?? null,
    ),
    findGroupByToken: jest.fn(
      async (t: string) => groups.find((g) => g.rsvpToken === t) ?? null,
    ),
    summary: jest.fn(async () => ({})),
    menuNames: jest.fn(async () => new Map()),
    listAllergens: jest.fn(async () => [
      { id: 'al-gluten', code: 'gluten', name: 'Gluten' },
    ]),
    recordInvitation: jest.fn(async () => undefined),
    markOpened: jest.fn(async () => undefined),
    applyRsvp: jest.fn(async () => true),
    confirmHealth: jest.fn(async () => true),
    findGuest: jest.fn(async (id: string) => {
      const g = groups.flatMap((x) => x.guests).find((x) => x.id === id);
      return g ? { ...g, weddingId: WEDDING } : null;
    }),
    updateGuest: jest.fn(async (id: string, data: object) => ({
      ...groups.flatMap((x) => x.guests).find((x) => x.id === id)!,
      ...data,
    })),
    recordDetailsSent: jest.fn(async () => undefined),
    createGroup: jest.fn(),
  } as unknown as jest.Mocked<WeddingGuestRepositoryPort>;
  const weddings = {
    findById: jest.fn(async () => w),
  } as unknown as WeddingRepositoryPort;
  const mailer: jest.Mocked<MailerPort> = {
    send: jest.fn(async () => undefined),
  };
  const config = {
    get: (k: string) =>
      k === 'RSVP_PUBLIC_URL' ? 'https://bodas.test/rsvp' : undefined,
  } as unknown as ConfigService;
  const guestsChanged = jest.fn(async () => undefined);
  const deliveries = { guestsChanged } as unknown as DeliveriesUseCases;
  const record = jest.fn<Promise<void>, Parameters<HistoryUseCases['record']>>(
    async () => undefined,
  );
  const history = { record } as unknown as HistoryUseCases;
  const answered = jest.fn(async () => undefined);
  const notices = { rsvp: answered } as unknown as NoticesUseCases;
  const portal = {
    publishedSite: () => Promise.resolve(null),
    weddingIdByPreview: async (t: string) => (t === 'demo' ? WEDDING : null),
    info: async () => null,
    sampleGuest: async () => ({
      id: 'ejemplo',
      rsvpStatus: 'ATTENDING',
      menuId: null,
      tableId: null,
    }),
    calendar: async (w: WeddingDetail) => (w.date ? 'BEGIN:VCALENDAR' : null),
  } as unknown as GuestPortalUseCases;
  const ask = jest.fn(async () => undefined);
  const music = {
    view: async () => ({
      state: 'OPEN',
      until: '2027-10-01',
      isComing: true,
      left: 3,
      own: [],
      songs: [],
    }),
    ask,
  } as unknown as MusicRequests;
  return {
    repo,
    mailer,
    guestsChanged,
    record,
    answered,
    ask,
    guests: new GuestsUseCases(
      repo,
      weddings,
      mailer,
      config,
      deliveries,
      history,
    ),
    rsvp: new RsvpUseCases(
      repo,
      weddings,
      deliveries,
      history,
      notices,
      portal,
      music,
    ),
  };
}

describe('reglas de invitados', () => {
  it('normaliza móviles españoles para WhatsApp', () => {
    expect(whatsappNumber('600 111 222')).toBe('34600111222');
    expect(whatsappNumber('+44 7700 900123')).toBe('447700900123');
    expect(whatsappNumber('0033 6 12 34 56 78')).toBe('33612345678');
    expect(whatsappNumber('123')).toBeNull();
  });

  it('el plazo incluye el día límite entero', () => {
    const deadline = new Date('2027-10-01T00:00:00Z');
    expect(rsvpOpen(deadline, new Date('2027-10-01T22:00:00Z'))).toBe(true);
    expect(rsvpOpen(deadline, new Date('2027-10-02T00:00:01Z'))).toBe(false);
    expect(rsvpOpen(null)).toBe(true);
  });
});

describe('alergias que apunta otra persona', () => {
  const NOTED = new Date('2027-01-02');
  const noted = (over: Partial<GuestGroup> = {}) =>
    group({
      guests: [
        {
          ...guest('a', 'Ana'),
          dietaryNotes: 'Sin nueces',
          healthNotedAt: NOTED,
        },
      ],
      ...over,
    });

  it('quedan por confirmar al apuntarlas, no al cambiar otra cosa', async () => {
    const { guests, repo } = setup();
    await guests.updateGuest(couple, 'a', { notes: 'Tía' });
    expect(repo.updateGuest.mock.calls[0][1]).not.toHaveProperty(
      'healthNotedAt',
    );
    await guests.updateGuest(couple, 'a', { dietaryNotes: 'Sin nueces' });
    expect(repo.updateGuest.mock.calls[1][1].healthNotedAt).toBeInstanceOf(
      Date,
    );
    const again = setup(wedding(), [noted()]);
    await again.guests.updateGuest(couple, 'a', { dietaryNotes: '' });
    expect(again.repo.updateGuest.mock.calls[0][1].healthNotedAt).toBeNull();
  });

  it('el mensaje que lo pide no las dice y salta a quien no tiene', async () => {
    const { guests, mailer, repo } = setup(wedding(), [
      noted(),
      group({ id: 'g2', rsvpToken: 't2' }),
    ]);
    const res = await guests.sendInvitations(couple, WEDDING, {
      channel: 'EMAIL',
      reminder: false,
      diets: true,
    });
    expect(res.map((r) => r.result)).toEqual(['SENT', 'SKIPPED']);
    const mail = mailer.send.mock.calls[0][0];
    expect(JSON.stringify(mail)).not.toMatch(/nueces|alergia/i);
    expect(repo.recordInvitation).not.toHaveBeenCalled();
  });

  it('el invitado las confirma, también con el plazo cerrado', async () => {
    const { rsvp, repo, record } = setup(
      wedding({ rsvpDeadline: new Date('2020-01-01') }),
      [noted({ healthConsentAt: NOTED })],
    );
    const view = await rsvp.view('tok');
    // El permiso de antes no vale para lo que otros han apuntado después.
    expect(view.group.healthConsent).toBe(false);
    expect(view.guests[0].healthPending).toBe(true);
    await rsvp.confirmHealth('tok', view.version);
    expect(repo.confirmHealth).toHaveBeenCalledWith('g1', view.version);
    expect(record).toHaveBeenCalledTimes(1);
    repo.confirmHealth.mockResolvedValueOnce(false);
    await expect(rsvp.confirmHealth('tok', 'vieja')).rejects.toMatchObject({
      code: 'WEDDING_RSVP_CHANGED',
    });
  });
});

describe('GuestsUseCases', () => {
  it('la finca ve la lista sin contactos ni enlace', async () => {
    const { guests } = setup();
    const view = await guests.list(venueStaff, WEDDING);
    expect(view.canEdit).toBe(false);
    expect(view.groups[0].rsvpUrl).toBeNull();
    expect(view.groups[0].contactEmail).toBeNull();
    expect(view.groups[0].guests[0].email).toBeNull();
  });

  it('la finca no puede añadir invitados', async () => {
    const { guests } = setup();
    await expect(
      guests.createGroup(venueStaff, WEDDING, { name: 'Tíos' }),
    ).rejects.toMatchObject({ code: 'WEDDING_FORBIDDEN' });
  });

  it('los novios ven su enlace de confirmación', async () => {
    const { guests } = setup();
    const view = await guests.list(couple, WEDDING);
    expect(view.canEdit).toBe(true);
    expect(view.groups[0].rsvpUrl).toBe('https://bodas.test/rsvp?t=tok');
  });

  it('WhatsApp devuelve el enlace wa.me y salta a quien no tiene móvil', async () => {
    const { guests, repo } = setup(wedding(), [
      group(),
      group({ id: 'g2', name: 'Amigos', contactPhone: null, rsvpToken: 't2' }),
    ]);
    const res = await guests.sendInvitations(couple, WEDDING, {
      channel: 'WHATSAPP',
      reminder: false,
    });
    expect(res[0].result).toBe('SENT');
    expect(res[0].whatsappUrl).toMatch(/^https:\/\/wa\.me\/34600111222\?text=/);
    expect(decodeURIComponent(res[0].whatsappUrl!)).toContain(
      'https://bodas.test/rsvp?t=tok',
    );
    expect(res[1]).toMatchObject({ result: 'SKIPPED' });
    expect(repo.recordInvitation).toHaveBeenCalledTimes(1);
  });

  it('el recordatorio no se manda a quien ya respondió', async () => {
    const { guests, mailer } = setup(wedding(), [
      group({ respondedAt: new Date() }),
    ]);
    const res = await guests.sendInvitations(planner, WEDDING, {
      channel: 'EMAIL',
      reminder: true,
    });
    expect(res[0].result).toBe('SKIPPED');
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('los detalles van solo a los grupos que vienen y no son una invitación', async () => {
    const { guests, repo } = setup(wedding(), [
      group({
        respondedAt: new Date(),
        guests: [{ ...guest('a', 'Ana'), rsvpStatus: 'ATTENDING' }],
      }),
      group({ id: 'g2', name: 'Amigos', rsvpToken: 't2' }),
    ]);
    const res = await guests.sendInvitations(couple, WEDDING, {
      channel: 'WHATSAPP',
      reminder: false,
      details: true,
    });
    expect(res.map((r) => r.result)).toEqual(['SENT', 'SKIPPED']);
    expect(decodeURIComponent(res[0].whatsappUrl!)).toMatch(
      /todo lo de nuestra boda:\n\S+t=tok\n/,
    );
    expect(repo.recordInvitation).not.toHaveBeenCalled();
    expect(repo.recordDetailsSent.mock.calls).toEqual([['g1']]);
  });

  it('preparar los WhatsApp da los enlaces sin apuntar ningún envío', async () => {
    const { guests, repo } = setup();
    const res = await guests.sendInvitations(planner, WEDDING, {
      channel: 'WHATSAPP',
      reminder: false,
      prepare: true,
    });
    expect(res[0].whatsappUrl).toMatch(/^https:\/\/wa\.me\//);
    expect(repo.recordInvitation).not.toHaveBeenCalled();
  });

  it('preparar los emails enseña el mensaje sin mandar nada', async () => {
    const { guests, repo, mailer } = setup();
    const [r] = await guests.sendInvitations(planner, WEDDING, {
      channel: 'EMAIL',
      reminder: true,
      prepare: true,
    });
    expect(r.text).toContain('¡Hola, Ana y Pedro!');
    expect(r.text).toContain('t=tok');
    expect(r.template).toContain('{nombres}');
    expect(mailer.send).not.toHaveBeenCalled();
    expect(repo.recordInvitation).not.toHaveBeenCalled();
  });

  it('sin móvil también da el mensaje, para copiarlo', async () => {
    const { guests } = setup(wedding(), [group({ contactPhone: null })]);
    const [r] = await guests.sendInvitations(couple, WEDDING, {
      channel: 'WHATSAPP',
      reminder: true,
      prepare: true,
    });
    expect(r).toMatchObject({ result: 'SKIPPED', whatsappUrl: null });
    expect(r.text).toContain('t=tok');
  });

  it('manda el mensaje cambiado a mano, con el enlace siempre', async () => {
    const { guests, mailer } = setup();
    await guests.sendInvitations(couple, WEDDING, {
      channel: 'EMAIL',
      reminder: true,
      message: '{nombres}, <b>¿venís?</b>\nUn beso',
    });
    const mail = mailer.send.mock.calls[0][0];
    expect(mail.text).toBe(
      'Ana y Pedro, <b>¿venís?</b>\nUn beso\n\nhttps://bodas.test/rsvp?t=tok',
    );
    expect(mail.html).toContain('&lt;b&gt;¿venís?&lt;/b&gt;<br />Un beso');
  });

  it('un mensaje vacío no sale', async () => {
    const { guests } = setup();
    await expect(
      guests.sendInvitations(couple, WEDDING, {
        channel: 'EMAIL',
        reminder: true,
        message: '  ',
      }),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
  });

  it('lo copiado y mandado a mano queda apuntado, aunque no haya móvil', async () => {
    const { guests, repo } = setup(wedding(), [group({ contactPhone: null })]);
    const [r] = await guests.sendInvitations(couple, WEDDING, {
      channel: 'WHATSAPP',
      reminder: true,
      copied: true,
    });
    expect(r.result).toBe('SENT');
    expect(repo.recordInvitation).toHaveBeenCalledWith(
      expect.objectContaining({ channel: 'WHATSAPP', isReminder: true }),
    );
  });

  it('pasada la boda ya no hay detalles que mandar', async () => {
    const { guests } = setup(
      wedding({ date: new Date('2020-06-06T00:00:00Z') }),
    );
    await expect(
      guests.sendInvitations(couple, WEDDING, {
        channel: 'WHATSAPP',
        reminder: false,
        details: true,
      }),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
  });

  it('un fallo de email queda registrado como FAILED', async () => {
    const { guests, mailer, repo } = setup();
    mailer.send.mockRejectedValueOnce(new Error('smtp'));
    const res = await guests.sendInvitations(planner, WEDDING, {
      channel: 'EMAIL',
      reminder: false,
    });
    expect(res[0].result).toBe('FAILED');
    expect(repo.recordInvitation).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'FAILED' }),
    );
  });
});

describe('RsvpUseCases', () => {
  it('un token desconocido no da pistas', async () => {
    const { rsvp } = setup();
    await expect(rsvp.view('nope')).rejects.toMatchObject({
      code: 'WEDDING_RSVP_NOT_FOUND',
    });
  });

  it('abrir el enlace marca la invitación como abierta', async () => {
    const { rsvp, repo } = setup();
    const view = await rsvp.view('tok');
    expect(view.wedding.coupleNames).toBe('Lucía y Marcos');
    expect(view.guests).toHaveLength(2);
    expect(repo.markOpened).toHaveBeenCalledWith('g1');
  });

  it('con su enlace pide una canción para el DJ, sin cuenta', async () => {
    const { rsvp, ask } = setup();
    expect((await rsvp.view('tok')).music).toEqual({
      until: '2027-10-01',
      left: 3,
      own: [],
    });
    await rsvp.askSong('tok', { title: 'Bailar pegados' });
    expect(ask).toHaveBeenCalledWith(
      expect.objectContaining({ id: WEDDING }),
      expect.objectContaining({ id: 'g1' }),
      null,
      { title: 'Bailar pegados' },
    );
    // En la prueba de los novios no se pide nada.
    expect((await rsvp.view('demo')).music).toBeNull();
    await expect(rsvp.askSong('demo', { title: 'x' })).rejects.toMatchObject({
      code: 'WEDDING_RSVP_NOT_FOUND',
    });
  });

  it('hay que responder por cada persona del grupo', async () => {
    const { rsvp } = setup();
    await expect(
      rsvp.submit('tok', { guests: [{ id: 'a', attending: true }] }),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
  });

  it('respeta el máximo de acompañantes', async () => {
    const { rsvp } = setup();
    await expect(
      rsvp.submit('tok', {
        guests: [
          { id: 'a', attending: true },
          { id: 'b', attending: true },
        ],
        plusOnes: [{ firstName: 'Luis' }, { firstName: 'Eva' }],
      }),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
  });

  it('guarda la respuesta y descarta alérgenos desconocidos', async () => {
    const { rsvp, repo } = setup();
    await rsvp.submit('tok', {
      guests: [
        {
          id: 'a',
          attending: true,
          allergenIds: ['al-gluten', 'otro'],
          needsBus: true,
        },
        { id: 'b', attending: false, needsBus: true },
      ],
      plusOnes: [{ firstName: 'Luis' }],
      note: '¡Allí estaremos!',
      healthConsent: true,
    });
    const [groupId, , answers, plusOnes, note, consent] =
      repo.applyRsvp.mock.calls[0];
    expect(groupId).toBe('g1');
    expect(answers).toEqual([
      expect.objectContaining({
        guestId: 'a',
        rsvpStatus: 'ATTENDING',
        allergenIds: ['al-gluten'],
        needsBus: true,
      }),
      expect.objectContaining({
        guestId: 'b',
        rsvpStatus: 'DECLINED',
        needsBus: false,
      }),
    ]);
    expect(plusOnes[0]).toMatchObject({
      guestId: null,
      data: { firstName: 'Luis', isPlusOne: true, menuId: null },
    });
    expect(note).toBe('¡Allí estaremos!');
    expect(consent).toBe(true);
  });

  it('no guarda alergias sin consentimiento, y sin alergias no lo pide', async () => {
    const { rsvp, repo } = setup();
    const answer = (dietaryNotes: string | null) =>
      rsvp.submit('tok', {
        guests: [
          { id: 'a', attending: true, dietaryNotes },
          { id: 'b', attending: false },
        ],
      });
    await expect(answer('Celíaca')).rejects.toMatchObject({
      code: 'WEDDING_INVALID',
    });
    expect(repo.applyRsvp).not.toHaveBeenCalled();
    await answer(null);
    expect(repo.applyRsvp.mock.calls[0][5]).toBe(false);
  });

  it.each([
    { diet: 'VEGAN' as const },
    { isPregnant: true },
    { severeAllergy: true },
  ])('también pide consentimiento para %j', async (needs) => {
    const { rsvp, repo } = setup();
    const input = {
      guests: [
        { id: 'a', attending: true, ...needs },
        { id: 'b', attending: false },
      ],
    };
    await expect(rsvp.submit('tok', input)).rejects.toMatchObject({
      code: 'WEDDING_INVALID',
    });
    await rsvp.submit('tok', { ...input, healthConsent: true });
    expect(repo.applyRsvp.mock.calls[0][5]).toBe(true);
  });

  describe('al volver a responder con acompañantes', () => {
    const luis = {
      ...guest('luis', 'Luis'),
      isPlusOne: true,
      menuId: 'vegano',
      tableId: 'mesa-1',
      seatNumber: 3,
      notes: 'Trona',
      needsBus: true,
      dietaryNotes: 'Vegano',
      allergens: [{ id: 'al-gluten', code: 'gluten', name: 'Gluten' }],
    };
    const eva = { ...guest('eva', 'Eva'), isPlusOne: true, menuId: 'olivar' };
    type PlusOnes = NonNullable<RsvpSubmitInput['plusOnes']>;
    const answer = async (plusOnes: PlusOnes) => {
      const s = setup(wedding(), [
        group({
          allowedPlusOnes: 2,
          guests: [guest('a', 'Ana'), luis, eva],
        }),
      ]);
      await s.rsvp.submit('tok', {
        guests: [{ id: 'a', attending: true }],
        plusOnes,
        healthConsent: true,
      });
      return s.repo.applyRsvp.mock.calls[0][3];
    };

    it('siguen siendo las mismas personas, con lo que ya tenían', async () => {
      const sent = await answer([
        { id: 'eva', firstName: 'Eva' },
        { id: 'luis', firstName: 'Luis', lastName: 'Gil' },
      ]);
      expect(sent.map((p) => p.guestId)).toEqual(['eva', 'luis']);
      expect(sent[1].data).toMatchObject({
        lastName: 'Gil',
        menuId: 'vegano',
        notes: 'Trona',
        needsBus: true,
        dietaryNotes: 'Vegano',
        allergenIds: ['al-gluten'],
      });
    });

    it('lo que sí se responde, se cambia', async () => {
      const [p] = await answer([
        {
          id: 'luis',
          firstName: 'Luis',
          dietaryNotes: null,
          needsBus: false,
          allergenIds: [],
        },
      ]);
      expect(p.data).toMatchObject({
        dietaryNotes: null,
        needsBus: false,
        allergenIds: [],
      });
    });

    it('una página antigua, que no manda la dieta, no borra una alergia grave', async () => {
      const s = setup(wedding(), [
        group({
          guests: [
            { ...guest('a', 'Ana'), severeAllergy: true, diet: 'VEGAN' },
            { ...guest('b', 'Berta'), severeAllergy: true, isPregnant: true },
          ],
        }),
      ]);
      await s.rsvp.submit('tok', {
        healthConsent: true,
        guests: [
          { id: 'a', attending: true },
          { id: 'b', attending: false },
        ],
      });
      const [a, b] = s.repo.applyRsvp.mock.calls[0][2];
      expect(a).toMatchObject({ severeAllergy: true, diet: 'VEGAN' });
      expect(b).toMatchObject({ severeAllergy: false, isPregnant: false });
      await s.rsvp.submit('tok', {
        healthConsent: true,
        guests: [
          { id: 'a', attending: true, severeAllergy: false, diet: null },
          { id: 'b', attending: false },
        ],
      });
      expect(s.repo.applyRsvp.mock.calls[1][2][0]).toMatchObject({
        severeAllergy: false,
        diet: null,
      });
    });

    it('sin id se reconoce por el nombre, una sola vez', async () => {
      const sent = await answer([
        { firstName: ' luis ', lastName: 'García' },
        { firstName: 'Luis', lastName: 'García' },
      ]);
      expect(sent.map((p) => p.guestId)).toEqual(['luis', null]);
    });

    it('el id manda sobre el nombre', async () => {
      const sent = await answer([
        { firstName: 'Luis', lastName: 'García' },
        { id: 'luis', firstName: 'Marcos' },
      ]);
      expect(sent.map((p) => p.guestId)).toEqual([null, 'luis']);
    });

    it('no toca a nadie que no sea acompañante del grupo', async () => {
      const [p, q] = await answer([
        { id: 'a', firstName: 'Otra' },
        { id: 'de-otra-boda', firstName: 'Nadie' },
      ]);
      expect([p.guestId, q.guestId]).toEqual([null, null]);
    });
  });

  it('no deja responder fuera de plazo', async () => {
    const { rsvp } = setup(
      wedding({ rsvpDeadline: new Date('2020-01-01T00:00:00Z') }),
    );
    await expect(
      rsvp.submit('tok', {
        guests: [
          { id: 'a', attending: true },
          { id: 'b', attending: true },
        ],
      }),
    ).rejects.toMatchObject({ code: 'WEDDING_RSVP_CLOSED' });
  });

  it('pasada la boda ya no se cambia la respuesta, aunque no hubiera plazo', async () => {
    const { rsvp } = setup(wedding({ date: new Date('2020-06-06T00:00:00Z') }));
    expect(await rsvp.view('tok')).toMatchObject({
      isOpen: false,
      isOver: true,
    });
    await expect(
      rsvp.submit('tok', {
        guests: [
          { id: 'a', attending: true },
          { id: 'b', attending: true },
        ],
      }),
    ).rejects.toMatchObject({ code: 'WEDDING_RSVP_CLOSED' });
  });

  it('si alguien cambia la respuesta mientras tanto, no se pisa', async () => {
    const { rsvp, repo } = setup();
    const { version } = await rsvp.view('tok');
    repo.applyRsvp.mockResolvedValueOnce(false);
    await expect(
      rsvp.submit('tok', {
        guests: [
          { id: 'a', attending: true },
          { id: 'b', attending: true },
        ],
        version,
      }),
    ).rejects.toMatchObject({ code: 'WEDDING_RSVP_CHANGED' });
    expect(repo.applyRsvp.mock.calls[0][6]).toBe(version);
  });

  it('un cambio de dieta, embarazo o alergia grave cuenta como otra respuesta', () => {
    const g = {
      id: 'a',
      firstName: 'Ana',
      lastName: null,
      rsvpStatus: 'ATTENDING',
      dietaryNotes: null,
      diet: null,
      isPregnant: false,
      severeAllergy: false,
      needsBus: false,
      allergens: [],
    };
    const versions = [
      g,
      { ...g, diet: 'VEGAN' },
      { ...g, isPregnant: true },
      { ...g, severeAllergy: true },
    ].map((x) => answersVersion([x], null));
    expect(new Set(versions).size).toBe(4);
  });

  it('el ejemplo no enseña a nadie de verdad, ni marca ni admite respuestas', async () => {
    const { rsvp, repo } = setup();
    const view = await rsvp.view('demo');
    expect(view).toMatchObject({ isPreview: true, isOpen: false });
    expect(JSON.stringify(view)).not.toContain('García');
    expect(repo.markOpened).not.toHaveBeenCalled();
    await expect(rsvp.submit('demo', { guests: [] })).rejects.toMatchObject({
      code: 'WEDDING_RSVP_NOT_FOUND',
    });
  });

  it('el calendario pide un enlace válido y una fecha', async () => {
    const { rsvp } = setup();
    expect(await rsvp.calendar('tok')).toContain('VCALENDAR');
    await expect(rsvp.calendar('nope')).rejects.toMatchObject({
      code: 'WEDDING_RSVP_NOT_FOUND',
    });
    await expect(
      setup(wedding({ date: null })).rsvp.calendar('tok'),
    ).rejects.toMatchObject({ code: 'WEDDING_RSVP_NOT_FOUND' });
  });

  it('una boda cancelada invalida los enlaces', async () => {
    const { rsvp } = setup(wedding({ status: 'CANCELLED' }));
    await expect(rsvp.view('tok')).rejects.toMatchObject({
      code: 'WEDDING_RSVP_NOT_FOUND',
    });
  });
});
