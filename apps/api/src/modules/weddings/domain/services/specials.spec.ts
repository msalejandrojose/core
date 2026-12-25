import { canSeeInvoice, canDeletePayments, canMarkPayment } from './finance';
import {
  canDeleteGuests,
  canEditGuests,
  canSeeDiets,
  canSeeGuestContacts,
  canSendInvitations,
} from './guests';
import { historyScope } from './history';
import {
  SPECIAL_RULES,
  WEDDING_SPECIALS,
  type WeddingSpecial,
} from './specials';
import { plannerMay, type WeddingActor } from './wedding-actor';

const W = 'w1';
const ref = { id: W, venueId: 'v1' };
const planner = (
  blocked: WeddingSpecial[] = [],
  more: Partial<WeddingActor> = {},
): WeddingActor => ({
  userId: 'u',
  planner: { read: true, write: true, blocked },
  venues: [],
  coupleWeddingIds: [],
  ...more,
});

describe('Permisos especiales de bodas', () => {
  it('sin quitar nada, van con su área', () => {
    const a = planner();
    expect(canSeeDiets(a, ref)).toBe(true);
    expect(canSeeGuestContacts(a, W)).toBe(true);
    expect(canDeleteGuests(a, W)).toBe(true);
    const reads = { ...a, planner: { read: true, write: false } };
    expect(plannerMay(reads, 'invitations')).toBe(false);
    expect(plannerMay(reads, 'contacts')).toBe(true);
  });

  it('quitar uno no quita el área', () => {
    const a = planner(['invitations', 'deleteGuests']);
    expect(canEditGuests(a, W)).toBe(true);
    expect(canSendInvitations(a, W)).toBe(false);
    expect(canDeleteGuests(a, W)).toBe(false);
  });

  it('a los novios y a la finca no les afecta', () => {
    const all = Object.keys(SPECIAL_RULES) as WeddingSpecial[];
    const couple = planner(all, { coupleWeddingIds: [W] });
    expect(canSeeDiets(couple, ref)).toBe(true);
    expect(canDeleteGuests(couple, W)).toBe(true);
    const venue = planner(all, { venues: [{ venueId: 'v1', role: 'STAFF' }] });
    expect(canSeeDiets(venue, ref)).toBe(true);
    expect(canSeeGuestContacts(venue, W)).toBe(false);
  });

  it('sin alergias, tampoco en el historial', () => {
    const s = historyScope(planner(['diets']), ref)!.sections;
    expect(s).not.toContain('DIET');
    expect(s).not.toContain('GUESTS');
    expect(s).toContain('MENUS');
  });

  it('sin ver los pagos no se marcan ni se borran', () => {
    const a = planner(['payments']);
    expect(canMarkPayment(a, W)).toBe(false);
    expect(canDeletePayments(a, W)).toBe(false);
    expect(canMarkPayment(planner(['deletePayments']), W)).toBe(true);
  });

  it('sin la comisión, sus facturas no salen; el gerente ve las suyas', () => {
    const inv = {
      kind: 'VENUE_COMMISSION' as const,
      status: 'ISSUED' as const,
      weddingId: W,
      venueId: 'v1',
    };
    expect(canSeeInvoice(planner(), inv)).toBe(true);
    expect(canSeeInvoice(planner(['commission']), inv)).toBe(false);
    expect(
      canSeeInvoice(planner(['commission']), { ...inv, kind: 'COUPLE_PACK' }),
    ).toBe(true);
    expect(
      canSeeInvoice(
        planner(['commission'], {
          venues: [{ venueId: 'v1', role: 'MANAGER' }],
        }),
        inv,
      ),
    ).toBe(true);
  });

  it('cada uno cuelga de su sección', () => {
    for (const s of WEDDING_SPECIALS)
      expect(s.code.startsWith(`${s.section}.`)).toBe(true);
    expect(new Set(WEDDING_SPECIALS.map((s) => s.code)).size).toBe(10);
  });
});
