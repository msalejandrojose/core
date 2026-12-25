import {
  onboardingProgress,
  onboardingSteps,
  partnerNames,
  type OnboardingFacts,
  type PlannerFacts,
} from './onboarding';

const none = { seen: [], skipped: [] };
const all = { venues: true, weddings: true, legal: true, team: true };
const org = (f: Partial<PlannerFacts> = {}): OnboardingFacts => ({
  view: 'PLANNER',
  facts: {
    venues: 0,
    weddings: 0,
    couples: 0,
    legalPublished: false,
    teamMembers: 1,
    can: all,
    ...f,
  },
});
const venue = (f = {}): OnboardingFacts => ({
  view: 'VENUE',
  facts: {
    hasContact: false,
    spaces: 0,
    markedDates: 0,
    menus: 0,
    members: 1,
    ...f,
  },
});
const status = (input: OnboardingFacts, marks = none) =>
  Object.fromEntries(
    onboardingSteps(input, marks).map((s) => [s.key, s.status]),
  );

describe('primeros pasos', () => {
  it('se marcan solos con lo que ya hay', () => {
    expect(status(org({ venues: 1 }))).toMatchObject({
      finca: 'DONE',
      boda: 'TODO',
    });
    expect(status(venue({ hasContact: true, members: 2 }))).toEqual({
      ficha: 'DONE',
      espacios: 'TODO',
      fechas: 'TODO',
      carta: 'TODO',
      equipo: 'DONE',
    });
  });

  it('invitar a los novios espera a que haya una boda', () => {
    expect(status(org()).novios).toBe('WAITING');
    expect(status(org({ weddings: 1 })).novios).toBe('TODO');
  });

  it('solo salen los pasos que esa persona puede hacer', () => {
    const keys = onboardingSteps(
      org({ can: { ...all, legal: false, team: false } }),
      none,
    ).map((s) => s.key);
    expect(keys).toEqual(['finca', 'boda', 'novios']);
  });

  it('se salta solo lo que se puede saltar', () => {
    const steps = onboardingSteps(venue(), {
      seen: ['espacios'],
      skipped: ['fechas', 'ficha'],
    });
    const by = (k: string) => steps.find((s) => s.key === k);
    expect(by('fechas')).toMatchObject({ status: 'DONE', skipped: true });
    expect(by('ficha')?.status).toBe('TODO');
    expect(by('espacios')?.status).toBe('TODO');
  });

  it('las alergias del catering son para más adelante y no cuentan', () => {
    const steps = onboardingSteps(
      {
        view: 'CATERER',
        facts: { weddings: 1, agendaHours: 2, hasNoticePreferences: false },
      },
      { seen: ['boda', 'avisos'], skipped: [] },
    );
    expect(steps.at(-1)?.status).toBe('LATER');
    expect(onboardingProgress(steps)).toEqual({
      done: 3,
      total: 3,
      finished: true,
    });
  });

  it('sabe cómo se llama la otra mitad de la pareja', () => {
    const w = { partnerAName: 'Marta', partnerBName: 'Hugo' };
    expect(partnerNames(w, 'Marta').partner).toBe('Hugo');
    expect(partnerNames(w, 'hugo')).toEqual({ me: 'Hugo', partner: 'Marta' });
    expect(partnerNames(w, null).partner).toBe('Hugo');
  });
});
