import { describe, expect, it, vi } from 'vitest';

vi.mock('@/api/client', () => ({ apiClient: {} }));

import {
  isOn,
  noticeWhen,
  withSwitch,
  type NoticePreferences,
} from './notices';

const prefs: NoticePreferences = {
  topics: (
    ['DELIVERED', 'CHANGED', 'DEADLINE', 'MESSAGE', 'VENUE_NOTE'] as const
  ).map((topic) => ({ topic, inApp: true, email: topic !== 'MESSAGE' })),
  deadlineLead: 'SEVEN_AND_TWO',
  emailMode: 'DAILY',
};
const of = (p: NoticePreferences, topic: string) =>
  p.topics.find((t) => t.topic === topic)!;

describe('interruptores de avisos', () => {
  it('cada uno cambia lo suyo y nada más', () => {
    const noEmail = withSwitch(prefs, 'email', false);
    expect(isOn(noEmail, 'email')).toBe(false);
    expect(isOn(noEmail, 'app')).toBe(true);
    expect(of(noEmail, 'DEADLINE').email).toBe(true);

    const noDeadlines = withSwitch(prefs, 'deadlines', false);
    expect(of(noDeadlines, 'DEADLINE')).toMatchObject({
      inApp: false,
      email: false,
    });
    expect(of(noDeadlines, 'CHANGED').inApp).toBe(true);
    expect(noDeadlines.emailMode).toBe('DAILY');
  });

  it('encender el email no manda un email por cada mensaje', () => {
    const on = withSwitch(withSwitch(prefs, 'email', false), 'email', true);
    expect(of(on, 'MESSAGE').email).toBe(false);
    expect(of(on, 'CHANGED').email).toBe(true);
  });
});

describe('noticeWhen', () => {
  it('hoy con hora, ayer y fecha corta', () => {
    const now = new Date(2026, 11, 10, 12);
    expect(noticeWhen(new Date(2026, 11, 10, 8).toISOString(), now)).toBe(
      'Hoy, 08:00',
    );
    expect(noticeWhen(new Date(2026, 11, 9, 23).toISOString(), now)).toBe(
      'Ayer',
    );
    expect(noticeWhen(new Date(2026, 11, 1, 8).toISOString(), now)).toBe(
      '1 dic',
    );
  });
});
