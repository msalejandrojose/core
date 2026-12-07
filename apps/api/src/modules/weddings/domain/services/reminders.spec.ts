import type { WeddingActor } from './wedding-actor';
import {
  actorForView,
  canCreateReminder,
  canSeeReminder,
  localDate,
  parseReminderText,
  reminderGroup,
  zonedToUtc,
} from './reminders';

// Viernes 4 de diciembre de 2026, 18:00 en Madrid (17:00 UTC).
const NOW = new Date('2026-12-04T17:00:00Z');

function actor(p: Partial<WeddingActor> = {}): WeddingActor {
  return {
    userId: 'u1',
    planner: { read: false, write: false },
    venues: [],
    coupleWeddingIds: [],
    ...p,
  };
}

describe('parseReminderText', () => {
  it('entiende día de la semana y hora', () => {
    const r = parseReminderText(
      'Recuérdame el martes a las 10 llamar a Javier por el plano de Carmen y Diego',
      NOW,
    );
    expect(r.date).toBe('2026-12-08');
    expect(r.hour).toBe(10);
    expect(r.title).toBe('Llamar a Javier por el plano de Carmen y Diego');
    expect(r.dueAt.toISOString()).toBe('2026-12-08T09:00:00.000Z');
  });

  it('mañana por la tarde', () => {
    const r = parseReminderText('mañana por la tarde revisar la factura', NOW);
    expect(r.date).toBe('2026-12-05');
    expect(r.hour).toBe(17);
    expect(r.title).toBe('Revisar la factura');
  });

  it('fecha con mes y hora con minutos', () => {
    const r = parseReminderText(
      'El 15 de diciembre a las 9:30 pagar a la banda',
      NOW,
    );
    expect(r.date).toBe('2026-12-15');
    expect([r.hour, r.minute]).toEqual([9, 30]);
    expect(r.title).toBe('Pagar a la banda');
  });

  it('"a las 5" sin más es por la tarde', () => {
    expect(parseReminderText('hoy a las 5 llamar a Rosa', NOW).hour).toBe(17);
  });

  it('sin fecha y con la hora pasada, mañana; sin hora, 9:00', () => {
    const r = parseReminderText('a las 10 recoger los trajes', NOW);
    expect(r.date).toBe('2026-12-05');
    const s = parseReminderText('Recoger los trajes en la tintorería', NOW);
    expect([s.date, s.hour, s.hasTime]).toEqual(['2026-12-05', 9, false]);
    expect(s.title).toBe('Recoger los trajes en la tintorería');
  });

  it('el mismo día de la semana es la semana que viene', () => {
    expect(parseReminderText('el viernes cerrar menús', NOW).date).toBe(
      '2026-12-11',
    );
  });

  it('fecha pasada sin año: el año que viene', () => {
    expect(parseReminderText('el 3 de enero cita', NOW).date).toBe(
      '2027-01-03',
    );
  });
});

describe('fechas en Madrid', () => {
  it('convierte hora local a UTC con horario de verano', () => {
    expect(zonedToUtc('2027-06-19', 12, 0).toISOString()).toBe(
      '2027-06-19T10:00:00.000Z',
    );
    expect(localDate(new Date('2026-12-04T23:30:00Z'))).toBe('2026-12-05');
  });

  it('agrupa por día', () => {
    expect(reminderGroup(new Date('2026-12-03T10:00:00Z'), false, NOW)).toBe(
      'LATE',
    );
    expect(reminderGroup(new Date('2026-12-04T19:00:00Z'), false, NOW)).toBe(
      'TODAY',
    );
    expect(reminderGroup(new Date('2026-12-09T10:00:00Z'), false, NOW)).toBe(
      'WEEK',
    );
    expect(reminderGroup(new Date('2027-01-09T10:00:00Z'), false, NOW)).toBe(
      'LATER',
    );
    expect(reminderGroup(new Date('2026-12-03T10:00:00Z'), true, NOW)).toBe(
      'DONE',
    );
  });
});

describe('quién ve y crea recordatorios', () => {
  const wedding = { id: 'w1', venueId: 'v1' };

  it('los de novios los ven los novios de esa boda', () => {
    const r = {
      createdById: 'planner',
      audience: 'COUPLE' as const,
      assigneeId: null,
      wedding,
    };
    expect(canSeeReminder(actor({ coupleWeddingIds: ['w1'] }), r)).toBe(true);
    expect(canSeeReminder(actor({ coupleWeddingIds: ['w2'] }), r)).toBe(false);
    expect(
      canSeeReminder(actor({ coupleWeddingIds: ['w1'] }), {
        ...r,
        assigneeId: 'otro',
      }),
    ).toBe(false);
  });

  it('los míos solo los veo yo', () => {
    const r = {
      createdById: 'x',
      audience: 'ME' as const,
      assigneeId: null,
      wedding,
    };
    expect(
      canSeeReminder(actor({ planner: { read: true, write: true } }), r),
    ).toBe(false);
  });

  it('la finca no crea recordatorios para los novios', () => {
    const finca = actor({ venues: [{ venueId: 'v1', role: 'MANAGER' }] });
    expect(canCreateReminder(finca, 'COUPLE', wedding)).not.toBeNull();
    expect(canCreateReminder(finca, 'VENUE', wedding)).toBeNull();
  });

  it('la vista de finca quita el perfil de organizador', () => {
    const both = actor({
      planner: { read: true, write: true },
      venues: [{ venueId: 'v1', role: 'MANAGER' }],
    });
    expect(actorForView(both, 'VENUE')?.planner.read).toBe(false);
    expect(actorForView(both, 'COUPLE')).toBeNull();
  });
});
