import {
  emailAgain,
  leadFor,
  noticeEmail,
  topicsFor,
  withDefaults,
} from './notices';

describe('avisos', () => {
  it('avisa del recordatorio más cercano y nunca de lo vencido', () => {
    expect(leadFor('SEVEN_AND_TWO', 8)).toBeNull();
    expect(leadFor('SEVEN_AND_TWO', 7)).toBe(7);
    expect(leadFor('SEVEN_AND_TWO', 5)).toBe(7);
    expect(leadFor('SEVEN_AND_TWO', 1)).toBe(2);
    expect(leadFor('TWO', 5)).toBeNull();
    expect(leadFor('SAME_DAY', 1)).toBeNull();
    expect(leadFor('SAME_DAY', 0)).toBe(0);
    expect(leadFor('SEVEN_AND_TWO', -1)).toBeNull();
  });

  it('lo no guardado sale con las opciones por defecto', () => {
    const p = withDefaults({ topics: { CHANGED: { email: false } } });
    expect(p.topics.CHANGED).toEqual({ inApp: true, email: false });
    expect(p.topics.DEADLINE).toEqual({ inApp: true, email: true });
    expect(p.emailMode).toBe('NOW');
  });

  it('no repite el email si no se ha leído el anterior', () => {
    const now = new Date('2027-05-02T10:00:00Z');
    const hours = (n: number) => new Date(now.getTime() - n * 3600_000);
    const was = { readAt: null, emailedAt: hours(2), inApp: true };
    expect(emailAgain(was, now)).toBe(false);
    expect(emailAgain({ ...was, readAt: hours(1) }, now)).toBe(true);
    expect(emailAgain({ ...was, emailedAt: hours(25) }, now)).toBe(true);
    expect(emailAgain({ ...was, inApp: false }, now)).toBe(true);
    expect(emailAgain({ ...was, emailedAt: null }, now)).toBe(true);
  });

  it('la finca no ve la opción de pagos', () => {
    const topics = topicsFor({
      userId: 'f',
      planner: { read: false, write: false },
      venues: [{ venueId: 'v1', role: 'MANAGER' }],
      coupleWeddingIds: [],
    });
    expect(topics).toEqual([
      'DELIVERED',
      'CHANGED',
      'MESSAGE',
      'APPOINTMENT',
      'OFFER',
    ]);
  });

  it('el email solo dice en qué boda', () => {
    expect(noticeEmail(['Ana & Luis']).subject).toBe(
      'Hay algo nuevo en Ana & Luis',
    );
    expect(noticeEmail(['A', 'B']).subject).toBe('Hay avisos nuevos');
  });
});
