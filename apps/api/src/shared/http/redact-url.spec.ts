import { redactUrl } from './redact-url';

describe('redactUrl', () => {
  it.each([
    ['/v1/rsvp/aB3_x-9', '/v1/rsvp/***'],
    ['/v1/rsvp/aB3_x-9.', '/v1/rsvp/***'],
    ['/v1/rsvp/aB3/otra?x=1', '/v1/rsvp/***/otra?x=1'],
    ['/v1/rsvp/aB3/calendar.ics', '/v1/rsvp/***/calendar.ics'],
    ['Cannot GET /v1/rsvp/aB3/otra', 'Cannot GET /v1/rsvp/***/otra'],
    ['/v1/me/devices/fcm:123', '/v1/me/devices/***'],
    ['/v1/files/view?token=abc&w=2', '/v1/files/view?token=***&w=2'],
    ['/cb?state=1&code=xyz', '/cb?state=1&code=***'],
  ])('%s', (url, expected) => expect(redactUrl(url)).toBe(expected));

  it('no toca lo que no lleva secretos', () => {
    for (const u of ['/v1/weddings/123/day', '/v1/me/devices', '/v1/x?page=2'])
      expect(redactUrl(u)).toBe(u);
  });
});
