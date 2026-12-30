// Fase 4: tareas por fases, cronograma del día, calendario y documentos.
// Reglas de quién ve y quién toca cada cosa según su perfil.
import {
  plannerCan,
  plannerMay,
  venueRoleOf,
  type WeddingActor,
} from './wedding-actor';

export type PartyRole = 'PLANNER' | 'VENUE' | 'COUPLE';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE' | 'BLOCKED';
export type DocumentKind =
  'CONTRACT' | 'ANNEX' | 'QUOTE' | 'INVOICE' | 'MENU' | 'FLOOR_PLAN' | 'OTHER';

export const PARTY_ROLES: PartyRole[] = ['PLANNER', 'VENUE', 'COUPLE'];
export const TASK_STATUSES: TaskStatus[] = [
  'TODO',
  'IN_PROGRESS',
  'DONE',
  'BLOCKED',
];
export const DOCUMENT_KINDS: DocumentKind[] = [
  'CONTRACT',
  'ANNEX',
  'QUOTE',
  'INVOICE',
  'MENU',
  'FLOOR_PLAN',
  'OTHER',
];

export interface WeddingRef {
  id: string;
  venueId: string | null;
}

const isCouple = (actor: WeddingActor, w: WeddingRef) =>
  actor.coupleWeddingIds.includes(w.id);
const isVenue = (actor: WeddingActor, w: WeddingRef) =>
  w.venueId !== null && venueRoleOf(actor, w.venueId) !== null;
const isVenueManager = (actor: WeddingActor, w: WeddingRef) =>
  w.venueId !== null && venueRoleOf(actor, w.venueId) === 'MANAGER';

// ── Tareas ───────────────────────────────────────────────────────────────

export interface TaskRef {
  responsible: PartyRole;
  visibleToCouple: boolean;
}

/**
 * El organizador ve todas; los novios, las marcadas como visibles para ellos;
 * la finca, solo las que le tocan.
 */
export function canSeeTask(
  actor: WeddingActor,
  w: WeddingRef,
  t: TaskRef,
): boolean {
  if (plannerCan(actor, 'weddings', 'READ', w.id)) return true;
  if (isCouple(actor, w) && t.visibleToCouple) return true;
  return isVenue(actor, w) && t.responsible === 'VENUE';
}

/** Crear, editar y borrar tareas y fases: el organizador. */
export function canManageTasks(actor: WeddingActor, w: WeddingRef): boolean {
  return plannerCan(actor, 'weddings', 'WRITE', w.id);
}

/** Añadir tareas para la finca: también su gerente. */
export function canAddVenueTasks(actor: WeddingActor, w: WeddingRef): boolean {
  return canManageTasks(actor, w) || isVenueManager(actor, w);
}

/** Cambiarla o borrarla: el organizador, o el gerente si la añadió la finca. */
export function canEditTask(
  actor: WeddingActor,
  w: WeddingRef,
  t: TaskRef & { byVenue: boolean },
): boolean {
  if (canManageTasks(actor, w)) return true;
  return isVenueManager(actor, w) && t.responsible === 'VENUE' && t.byVenue;
}

/** Cambiar el estado: el organizador, o la parte responsable si la ve. */
export function canUpdateTaskStatus(
  actor: WeddingActor,
  w: WeddingRef,
  t: TaskRef,
): boolean {
  if (plannerCan(actor, 'weddings', 'WRITE', w.id)) return true;
  if (t.responsible === 'COUPLE')
    return isCouple(actor, w) && t.visibleToCouple;
  if (t.responsible === 'VENUE') return isVenue(actor, w);
  return false;
}

/**
 * Decir quién de los dos la hace: el organizador o cualquiera de los novios,
 * que se las reparten entre ellos.
 */
export function canAssignTask(
  actor: WeddingActor,
  w: WeddingRef,
  t: TaskRef,
): boolean {
  if (canManageTasks(actor, w)) return true;
  return t.responsible === 'COUPLE' && t.visibleToCouple && isCouple(actor, w);
}

/** Fecha límite a partir de "N meses antes de la boda" (null sin fecha). */
export function dueDateFor(
  weddingDate: Date | null,
  monthsBefore: number,
): Date | null {
  if (!weddingDate) return null;
  const d = new Date(weddingDate);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - Math.floor(monthsBefore));
  const days = Math.round((monthsBefore % 1) * 30);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  if (days) d.setUTCDate(d.getUTCDate() - days);
  return d;
}

/** Con menos de esto no se guarda aparte el último mes: se aprieta todo. */
const KEEP_LAST_MONTH_DAYS = 60;
const DAY_MS = 86_400_000;

/**
 * Fechas límite del plan por defecto. Si la boda está más cerca de lo que dura
 * el plan, las tareas se reparten en el tiempo que queda, en el mismo orden,
 * para no empezar con retrasos. Las del último mes conservan su fecha mientras
 * quepan.
 */
export function planSchedule(
  weddingDate: Date | null,
  today: Date,
): { squeezed: boolean; dueDate: (monthsBefore: number) => Date | null } {
  const natural = (m: number) => dueDateFor(weddingDate, m);
  const longest = Math.max(
    ...DEFAULT_PLAN.flatMap((p) => p.tasks.map((t) => t.monthsBefore)),
  );
  if (!weddingDate || weddingDate <= today || natural(longest)! >= today)
    return { squeezed: false, dueDate: natural };

  const left = (weddingDate.getTime() - today.getTime()) / DAY_MS;
  const kept = left >= KEEP_LAST_MONTH_DAYS ? 1 : 0;
  const days = (natural(kept)!.getTime() - today.getTime()) / DAY_MS;
  // Una semana de margen para lo primero, si cabe.
  const first = Math.min(7, Math.round(days / 10));
  return {
    squeezed: true,
    dueDate: (m) => {
      if (m <= kept) return natural(m);
      const progress = (longest - m) / (longest - kept);
      const offset = Math.round(first + progress * (days - first));
      return new Date(today.getTime() + offset * DAY_MS);
    },
  };
}

export interface PlanTemplatePhase {
  name: string;
  monthsBefore: number;
  tasks: {
    title: string;
    responsible: PartyRole;
    monthsBefore: number;
    visibleToCouple?: boolean;
  }[];
}

/** Plan por defecto, con las fases del prototipo. */
export const DEFAULT_PLAN: PlanTemplatePhase[] = [
  {
    name: 'Arranque',
    monthsBefore: 12,
    tasks: [
      {
        title: 'Firmar el contrato con la organizadora',
        responsible: 'COUPLE',
        monthsBefore: 12,
      },
      {
        title: 'Reservar la fecha en la finca',
        responsible: 'PLANNER',
        monthsBefore: 12,
      },
      {
        title: 'Definir presupuesto objetivo',
        responsible: 'COUPLE',
        monthsBefore: 11,
      },
      {
        title: 'Primera lista de invitados',
        responsible: 'COUPLE',
        monthsBefore: 10,
      },
    ],
  },
  {
    name: 'Proveedores',
    monthsBefore: 9,
    tasks: [
      {
        title: 'Elegir fotógrafo y vídeo',
        responsible: 'COUPLE',
        monthsBefore: 9,
      },
      {
        title: 'Pedir presupuestos de flores y decoración',
        responsible: 'PLANNER',
        monthsBefore: 8,
      },
      {
        title: 'Contratar música para ceremonia y fiesta',
        responsible: 'COUPLE',
        monthsBefore: 7,
      },
      {
        title: 'Contratar autobuses para invitados',
        responsible: 'PLANNER',
        monthsBefore: 6,
      },
    ],
  },
  {
    name: 'Invitados',
    monthsBefore: 5,
    tasks: [
      {
        title: 'Cerrar la lista de invitados',
        responsible: 'COUPLE',
        monthsBefore: 5,
      },
      {
        title: 'Enviar las invitaciones',
        responsible: 'PLANNER',
        monthsBefore: 4,
      },
      {
        title: 'Recordatorio a quien no ha respondido',
        responsible: 'PLANNER',
        monthsBefore: 1.5,
      },
    ],
  },
  {
    name: 'Menú y prueba',
    monthsBefore: 4,
    tasks: [
      {
        title: 'Prueba de menú en la finca',
        responsible: 'VENUE',
        monthsBefore: 4,
      },
      {
        title: 'Elegir menús e infantil',
        responsible: 'COUPLE',
        monthsBefore: 3,
      },
      {
        title: 'Confirmar alergias e intolerancias',
        responsible: 'PLANNER',
        monthsBefore: 1,
      },
    ],
  },
  {
    name: 'Últimos detalles',
    monthsBefore: 1,
    tasks: [
      { title: 'Plano de mesas', responsible: 'COUPLE', monthsBefore: 1 },
      {
        title: 'Enviar hoja de cocina a la finca',
        responsible: 'PLANNER',
        monthsBefore: 0.5,
      },
      {
        title: 'Cronograma del día con la finca',
        responsible: 'VENUE',
        monthsBefore: 0.5,
      },
      {
        title: 'Montaje de espacios',
        responsible: 'VENUE',
        monthsBefore: 0,
        visibleToCouple: false,
      },
    ],
  },
];

// ── Cronograma ───────────────────────────────────────────────────────────

/** Organizador y finca ven todo; los novios, lo marcado como visible. */
export function canSeeTimelineItem(
  actor: WeddingActor,
  w: WeddingRef,
  item: { visibleToCouple: boolean },
): boolean {
  if (plannerCan(actor, 'weddings', 'READ', w.id) || isVenue(actor, w))
    return true;
  return isCouple(actor, w) && item.visibleToCouple;
}

/** Editar el cronograma: organizador o gerente de la finca. */
export function canEditTimeline(actor: WeddingActor, w: WeddingRef): boolean {
  return (
    plannerCan(actor, 'weddings', 'WRITE', w.id) || isVenueManager(actor, w)
  );
}

// ── Documentos ───────────────────────────────────────────────────────────

export interface DocumentRef {
  visibleToCouple: boolean;
  visibleToVenue: boolean;
}

export function canSeeDocument(
  actor: WeddingActor,
  w: WeddingRef,
  d: DocumentRef,
  signerIds: string[] = [],
): boolean {
  if (plannerCan(actor, 'weddings', 'READ', w.id)) return true;
  if (signerIds.includes(actor.userId)) return true;
  if (isCouple(actor, w) && d.visibleToCouple) return true;
  return isVenue(actor, w) && d.visibleToVenue;
}

/** Subir documentos: organizador o gerente de la finca (solo visibles para la finca). */
export function canUploadDocument(actor: WeddingActor, w: WeddingRef): boolean {
  return (
    plannerCan(actor, 'weddings', 'WRITE', w.id) || isVenueManager(actor, w)
  );
}

/** Pedir la firma de los novios: la organización con ese permiso. */
export function canRequestSignatures(
  actor: WeddingActor,
  w: WeddingRef,
): boolean {
  return plannerMay(actor, 'signatures', w.id);
}

/** Editar visibilidad y borrar: el organizador. */
export function canManageDocuments(
  actor: WeddingActor,
  w: WeddingRef,
): boolean {
  return plannerCan(actor, 'weddings', 'WRITE', w.id);
}
