// Primeros pasos de cada perfil: qué pasos hay y cuándo están hechos.
//
// Los pasos se marcan solos con los datos que ya hay (una finca creada, un
// espacio añadido…). Unos pocos solo se pueden dar por hechos al abrirlos
// (`seen`) y otros se pueden saltar (`skipped`). Los textos los pone cada app.

export const ONBOARDING_VIEWS = [
  'PLANNER',
  'VENUE',
  'CATERER',
  'COUPLE',
] as const;
export type OnboardingView = (typeof ONBOARDING_VIEWS)[number];

/** La organización es una sola: no tiene id propio. */
export const ORG_SCOPE = 'org';

/** Días en grande en el inicio; después se quedan en una tira. */
export const ONBOARDING_FULL_DAYS = 3;

/** Confirmar fecha, lugar e invitados al entrar los novios. No cuenta como paso. */
export const WELCOME_STEP = 'datos';

export const ONBOARDING_STEP_STATUSES = [
  'DONE',
  'TODO',
  /** Cuenta, pero falta algo antes para poder hacerlo. */
  'WAITING',
  /** Es para más adelante y no cuenta. */
  'LATER',
] as const;
export type OnboardingStepStatus = (typeof ONBOARDING_STEP_STATUSES)[number];

export interface OnboardingStep {
  key: string;
  status: OnboardingStepStatus;
  /** Dicho que no hace falta, en vez de hecho. */
  skipped: boolean;
  canSkip: boolean;
}

export interface OnboardingMarks {
  seen: string[];
  skipped: string[];
}

interface StepRule {
  key: string;
  done: boolean;
  canSkip?: boolean;
  /** Se da por hecho al abrirlo. */
  bySeeing?: boolean;
  waiting?: boolean;
  later?: boolean;
  /** Sin permiso para hacerlo, el paso no sale. */
  allowed?: boolean;
}

export interface PlannerFacts {
  venues: number;
  weddings: number;
  couples: number;
  legalPublished: boolean;
  teamMembers: number;
  can: { venues: boolean; weddings: boolean; legal: boolean; team: boolean };
}

export interface VenueFacts {
  hasContact: boolean;
  spaces: number;
  /** Fechas que ha marcado la finca, no las que ocupan las bodas. */
  markedDates: number;
  menus: number;
  members: number;
}

export interface CatererFacts {
  weddings: number;
  agendaHours: number;
  hasNoticePreferences: boolean;
}

export interface CoupleFacts {
  couple: number;
  guestGroups: number;
  siteChanged: boolean;
}

export type OnboardingFacts =
  | { view: 'PLANNER'; facts: PlannerFacts }
  | { view: 'VENUE'; facts: VenueFacts }
  | { view: 'CATERER'; facts: CatererFacts }
  | { view: 'COUPLE'; facts: CoupleFacts };

function rulesOf(input: OnboardingFacts): StepRule[] {
  switch (input.view) {
    case 'PLANNER': {
      const f = input.facts;
      return [
        { key: 'finca', done: f.venues > 0, allowed: f.can.venues },
        { key: 'boda', done: f.weddings > 0, allowed: f.can.weddings },
        { key: 'legal', done: f.legalPublished, allowed: f.can.legal },
        {
          key: 'novios',
          done: f.couples > 0,
          waiting: f.weddings === 0,
          allowed: f.can.weddings,
        },
        {
          key: 'equipo',
          done: f.teamMembers > 1,
          canSkip: true,
          allowed: f.can.team,
        },
      ];
    }
    case 'VENUE': {
      const f = input.facts;
      return [
        { key: 'ficha', done: f.hasContact },
        { key: 'espacios', done: f.spaces > 0 },
        { key: 'fechas', done: f.markedDates > 0, canSkip: true },
        { key: 'carta', done: f.menus > 0, canSkip: true },
        { key: 'equipo', done: f.members > 1, canSkip: true },
      ];
    }
    case 'CATERER': {
      const f = input.facts;
      return [
        {
          key: 'boda',
          done: false,
          bySeeing: true,
          waiting: f.weddings === 0,
        },
        { key: 'pruebas', done: f.agendaHours > 0, canSkip: true },
        { key: 'avisos', done: f.hasNoticePreferences, bySeeing: true },
        { key: 'alergias', done: false, later: true },
      ];
    }
    case 'COUPLE': {
      const f = input.facts;
      return [
        { key: 'pareja', done: f.couple > 1 },
        { key: 'invitados', done: f.guestGroups > 0 },
        { key: 'web', done: f.siteChanged },
        { key: 'tareas', done: false, bySeeing: true },
      ];
    }
  }
}

export function onboardingSteps(
  input: OnboardingFacts,
  marks: OnboardingMarks,
): OnboardingStep[] {
  return rulesOf(input)
    .filter((r) => r.allowed !== false)
    .map((r) => {
      const canSkip = r.canSkip ?? false;
      const skipped = !r.done && canSkip && marks.skipped.includes(r.key);
      const done =
        r.done ||
        skipped ||
        ((r.bySeeing ?? false) && marks.seen.includes(r.key));
      return {
        key: r.key,
        status: r.later
          ? 'LATER'
          : done
            ? 'DONE'
            : r.waiting
              ? 'WAITING'
              : 'TODO',
        skipped,
        canSkip,
      };
    });
}

export function onboardingProgress(steps: OnboardingStep[]): {
  done: number;
  total: number;
  finished: boolean;
} {
  const counted = steps.filter((s) => s.status !== 'LATER');
  const done = counted.filter((s) => s.status === 'DONE').length;
  return { done, total: counted.length, finished: done === counted.length };
}

/** Pasos que se pueden marcar a mano: al abrirlos o para saltarlos. */
export const SEEABLE: Record<OnboardingView, readonly string[]> = {
  PLANNER: [],
  VENUE: [],
  CATERER: ['boda', 'avisos'],
  COUPLE: [WELCOME_STEP, 'tareas'],
};
export const SKIPPABLE: Record<OnboardingView, readonly string[]> = {
  PLANNER: ['equipo'],
  VENUE: ['fechas', 'carta', 'equipo'],
  CATERER: ['pruebas'],
  COUPLE: [],
};

/**
 * Cómo se llama la otra mitad de la pareja. Quien entra primero es la persona
 * de contacto, que se da de alta con el primer nombre de la boda.
 */
export function partnerNames(
  wedding: { partnerAName: string; partnerBName: string },
  firstName: string | null,
): { me: string; partner: string } {
  const same = (a: string) =>
    a.trim().toLowerCase() === (firstName ?? '').trim().toLowerCase();
  return same(wedding.partnerBName) && !same(wedding.partnerAName)
    ? { me: wedding.partnerBName, partner: wedding.partnerAName }
    : { me: wedding.partnerAName, partner: wedding.partnerBName };
}
