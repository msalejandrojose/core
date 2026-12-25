import { canSeeBudget, canSeeInvoice, canManageInvoices } from './finance';
import { canEditGuests, canSeeGuests } from './guests';
import { canArrangeGuests } from './menus';
import { canSeeThread, normalizeNewThread } from './operations';
import { canManageTasks } from './planning';
import { roleSectionLevels, teamRole, TEAM_ROLES } from './team';
import {
  canEditVenue,
  canSeeVenue,
  canSeeWedding,
  canSeeWeddingAmounts,
  plannerCan,
  plannerPermissions,
  weddingScopeOf,
  type WeddingActor,
} from './wedding-actor';

const MINE = 'w-mine';
const OTHER = 'w-other';

/** Actor como lo dejaría el resolver con uno de los cuatro roles. */
function withRole(code: string): WeddingActor {
  const r = teamRole(code)!;
  return {
    userId: code,
    planner: {
      read: r.areas.weddings !== 'NONE',
      write: r.areas.weddings === 'WRITE',
      areas: { ...r.areas },
      ...(r.allWeddings ? {} : { onlyWeddingIds: [MINE] }),
    },
    venues: [],
    coupleWeddingIds: [],
  };
}

const admin = withRole('organizador');
const coord = withRole('bodas-coordinacion');
const fin = withRole('bodas-finanzas');
const ext = withRole('bodas-colaborador');
/** El de antes: solo `read`/`write`, sin áreas (p. ej. el admin de la plataforma). */
const legacy: WeddingActor = {
  userId: 'legacy',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};

const w = (id: string) => ({ id, venueId: 'v1' });

describe('roles del equipo', () => {
  it('administrador y el organizador de antes lo ven y editan todo', () => {
    for (const a of [admin, legacy]) {
      expect(canSeeWedding(a, w(OTHER))).toBe(true);
      expect(canManageTasks(a, w(OTHER))).toBe(true);
      expect(canEditGuests(a, OTHER)).toBe(true);
      expect(canSeeBudget(a, OTHER)).toBe(true);
      expect(canEditVenue(a, 'v1')).toBe(true);
      expect(plannerCan(a, 'team', 'WRITE')).toBe(true);
      expect(canManageInvoices(a)).toBe(true);
      expect(weddingScopeOf(a)).toEqual({ all: true });
    }
  });

  it('coordinación: solo sus bodas; dinero y fincas, solo ver; sin equipo', () => {
    expect(canSeeWedding(coord, w(MINE))).toBe(true);
    expect(canSeeWedding(coord, w(OTHER))).toBe(false);
    expect(canManageTasks(coord, w(MINE))).toBe(true);
    expect(canManageTasks(coord, w(OTHER))).toBe(false);
    expect(canEditGuests(coord, MINE)).toBe(true);
    expect(canArrangeGuests(coord, OTHER)).toBe(false);
    expect(canSeeBudget(coord, MINE)).toBe(true);
    expect(canSeeWeddingAmounts(coord, MINE)).toBe(true);
    expect(plannerCan(coord, 'finance', 'WRITE', MINE)).toBe(false);
    expect(canSeeVenue(coord, 'v1')).toBe(true);
    expect(canEditVenue(coord, 'v1')).toBe(false);
    expect(plannerCan(coord, 'team', 'READ')).toBe(false);
    expect(weddingScopeOf(coord)).toEqual({
      all: false,
      venueIds: [],
      weddingIds: [MINE],
    });
  });

  it('finanzas: todas las bodas para ver, el dinero para editar, sin invitados ni mensajes', () => {
    expect(canSeeWedding(fin, w(OTHER))).toBe(true);
    expect(canManageTasks(fin, w(OTHER))).toBe(false);
    expect(canSeeGuests(fin, { id: OTHER, venueId: null })).toBe(false);
    expect(plannerCan(fin, 'finance', 'WRITE', OTHER)).toBe(true);
    expect(canManageInvoices(fin)).toBe(true);
    expect(
      canSeeThread(fin, {
        weddingId: OTHER,
        venueId: null,
        includesVenue: false,
        includesCouple: true,
      }),
    ).toBe(false);
  });

  it('colaborador externo: sus bodas solo para ver, sin dinero, y habla con los novios', () => {
    expect(canSeeWedding(ext, w(MINE))).toBe(true);
    expect(canSeeWedding(ext, w(OTHER))).toBe(false);
    expect(canManageTasks(ext, w(MINE))).toBe(false);
    expect(canSeeGuests(ext, { id: MINE, venueId: null })).toBe(true);
    expect(canEditGuests(ext, MINE)).toBe(false);
    expect(canSeeBudget(ext, MINE)).toBe(false);
    expect(canSeeWeddingAmounts(ext, MINE)).toBe(false);
    expect(canSeeVenue(ext, 'v1')).toBe(false);
    const thread = {
      weddingId: MINE,
      venueId: null,
      includesVenue: false,
      includesCouple: true,
    };
    expect(canSeeThread(ext, thread)).toBe(true);
    expect(canSeeThread(ext, { ...thread, weddingId: OTHER })).toBe(false);
    expect(
      normalizeNewThread(ext, {
        wedding: { id: MINE, venueId: null },
        venueId: null,
        includesVenue: false,
        includesCouple: true,
      }).ok,
    ).toBe(true);
  });

  it('facturas: quien solo ve sus bodas, las de esas bodas y sin comisiones sueltas', () => {
    const inv = (weddingId: string | null) => ({
      kind: 'COUPLE_PACK' as const,
      status: 'DRAFT' as const,
      weddingId,
      venueId: null,
    });
    expect(canSeeInvoice(coord, inv(MINE))).toBe(true);
    expect(canSeeInvoice(coord, inv(OTHER))).toBe(false);
    expect(canSeeInvoice(coord, inv(null))).toBe(false);
    expect(canManageInvoices(coord)).toBe(false);
  });

  it('el front recibe el nivel de cada área', () => {
    expect(plannerPermissions(ext)).toEqual({
      allWeddings: false,
      weddingIds: [MINE],
      areas: {
        weddings: 'READ',
        guests: 'READ',
        finance: 'NONE',
        venues: 'NONE',
        messages: 'WRITE',
        team: 'NONE',
      },
      specials: {
        signatures: false,
        history: true,
        contacts: true,
        diets: true,
        invitations: false,
        deleteGuests: false,
        payments: false,
        issueInvoices: false,
        deletePayments: false,
        commission: false,
      },
    });
  });

  it('el seed guarda la base y solo las áreas que cambian', () => {
    expect(roleSectionLevels(teamRole('organizador')!)).toEqual([
      { section: 'weddings', level: 'WRITE' },
    ]);
    expect(roleSectionLevels(teamRole('bodas-finanzas')!)).toEqual([
      { section: 'weddings', level: 'READ' },
      { section: 'weddings.guests', level: 'NONE' },
      { section: 'weddings.finance', level: 'WRITE' },
      { section: 'weddings.messages', level: 'NONE' },
      { section: 'weddings.team', level: 'NONE' },
    ]);
    expect(roleSectionLevels(teamRole('bodas-colaborador')!).at(-1)).toEqual({
      section: 'weddings.all',
      level: 'NONE',
    });
    expect(TEAM_ROLES).toHaveLength(4);
  });
});
