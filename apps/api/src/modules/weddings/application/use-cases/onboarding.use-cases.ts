import { Inject, Injectable } from '@nestjs/common';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
} from '../../domain/errors/wedding.errors';
import { catererSince } from '../../domain/services/caterer';
import { canManageLegal } from '../../domain/services/legal';
import {
  ONBOARDING_FULL_DAYS,
  onboardingProgress,
  onboardingSteps,
  ORG_SCOPE,
  partnerNames,
  SEEABLE,
  SKIPPABLE,
  WELCOME_STEP,
  type OnboardingFacts,
  type OnboardingStep,
  type OnboardingView,
} from '../../domain/services/onboarding';
import { localDate } from '../../domain/services/reminders';
import { ACTIVE_TEAM_ROLES } from '../../domain/services/active-roles';
import {
  plannerCan,
  weddingScopeOf,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_ONBOARDING_REPOSITORY,
  type WeddingOnboardingRepositoryPort,
} from '../ports/wedding-onboarding-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { WeddingActorResolver } from './wedding-actor.resolver';

const DAY_MS = 86_400_000;

export interface OnboardingGuide {
  view: OnboardingView;
  scopeId: string;
  steps: OnboardingStep[];
  done: number;
  total: number;
  finished: boolean;
  hidden: boolean;
  /** Pasados los primeros días, en el inicio va una tira con lo siguiente. */
  compact: boolean;
  /** Boda que abre el paso de los novios o el del catering. */
  weddingId: string | null;
  couple: {
    /** Falta que confirme la fecha, el lugar y los invitados. */
    welcome: boolean;
    partnerName: string;
    /** Email al que se invitó a la otra persona, y si ya ha entrado. */
    partnerEmail: string | null;
    partnerEntered: boolean;
  } | null;
}

export interface OnboardingChange {
  view: OnboardingView;
  scopeId: string;
  seen?: string;
  skip?: string;
  hidden?: boolean;
  closed?: boolean;
}

interface Found {
  data: OnboardingFacts;
  weddingId: string | null;
  couple: OnboardingGuide['couple'];
}

/**
 * Primeros pasos de cada perfil. Quien llega a algo ya montado (otra persona
 * del equipo, una cuenta de antes) no los ve; quien los empieza los tiene
 * hasta que los termina y los cierra.
 */
@Injectable()
export class OnboardingUseCases {
  constructor(
    @Inject(WEDDING_ONBOARDING_REPOSITORY)
    private readonly repo: WeddingOnboardingRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    private readonly actors: WeddingActorResolver,
  ) {}

  /** Los pasos que le tocan ahora, o `null` si no hay nada que enseñar. */
  async guide(
    actor: WeddingActor,
    view: OnboardingView,
    now = new Date(),
  ): Promise<OnboardingGuide | null> {
    let ended: OnboardingGuide | null = null;
    // Con varias fincas, de una en una: la primera que tenga algo pendiente.
    for (const scopeId of scopesOf(actor, view)) {
      const guide = await this.guideOf(actor, view, scopeId, now);
      if (guide && !guide.finished) return guide;
      ended ??= guide;
    }
    return ended;
  }

  async change(
    actor: WeddingActor,
    input: OnboardingChange,
    now = new Date(),
  ): Promise<OnboardingGuide | null> {
    const { view, scopeId } = input;
    if (!scopesOf(actor, view).includes(scopeId))
      throw new WeddingForbiddenError('onboarding');
    if (input.seen && !SEEABLE[view].includes(input.seen))
      throw new WeddingInvalidError(
        'Ese paso se marca solo cuando esté hecho.',
      );
    if (input.skip && !SKIPPABLE[view].includes(input.skip))
      throw new WeddingInvalidError('Ese paso no se puede saltar.');

    const key = { userId: actor.userId, view, scopeId };
    const row = await this.repo.find(key);
    const add = (list: string[] | undefined, step: string) => [
      ...new Set([...(list ?? []), step]),
    ];
    await this.repo.save(key, {
      ...(input.seen && { seen: add(row?.seen, input.seen) }),
      ...(input.skip && { skipped: add(row?.skipped, input.skip) }),
      ...(input.hidden !== undefined && {
        hiddenAt: input.hidden ? now : null,
      }),
      ...(input.closed && { closedAt: now }),
    });
    return this.guide(actor, view, now);
  }

  private async guideOf(
    actor: WeddingActor,
    view: OnboardingView,
    scopeId: string,
    now: Date,
  ): Promise<OnboardingGuide | null> {
    const key = { userId: actor.userId, view, scopeId };
    let row = await this.repo.find(key);
    if (row?.closedAt) return null;
    const found = await this.factsOf(
      actor,
      view,
      scopeId,
      row?.seen ?? [],
      now,
    );
    if (!found) return null;

    const steps = onboardingSteps(found.data, {
      seen: row?.seen ?? [],
      skipped: await this.repo.skippedIn(view, scopeId),
    });
    if (!steps.length) return null;
    const progress = onboardingProgress(steps);
    // Ya estaba todo hecho al llegar, o los terminó con los pasos ocultos.
    if (progress.finished && (!row || row.hiddenAt)) return null;
    row ??= await this.repo.save(key, {});

    return {
      view,
      scopeId,
      steps,
      ...progress,
      hidden: row.hiddenAt !== null,
      compact:
        now.getTime() - row.startedAt.getTime() >=
        ONBOARDING_FULL_DAYS * DAY_MS,
      weddingId: found.weddingId,
      couple: found.couple,
    };
  }

  private async factsOf(
    actor: WeddingActor,
    view: OnboardingView,
    scopeId: string,
    seen: string[],
    now: Date,
  ): Promise<Found | null> {
    switch (view) {
      case 'PLANNER': {
        const facts = await this.repo.plannerFacts([...ACTIVE_TEAM_ROLES]);
        return {
          data: {
            view,
            facts: {
              ...facts,
              can: {
                venues: plannerCan(actor, 'venues', 'WRITE'),
                weddings: plannerCan(actor, 'weddings', 'WRITE'),
                legal: canManageLegal(actor),
                team: plannerCan(actor, 'team', 'WRITE'),
              },
            },
          },
          weddingId: facts.couples
            ? null
            : await this.repo.weddingWithoutCouple(weddingScopeOf(actor)),
          couple: null,
        };
      }
      case 'VENUE':
        return {
          data: { view, facts: await this.repo.venueFacts(scopeId) },
          weddingId: null,
          couple: null,
        };
      case 'CATERER': {
        const { firstWeddingId, ...facts } = await this.repo.catererFacts(
          scopeId,
          actor.userId,
          new Date(`${catererSince(now)}T00:00:00.000Z`),
        );
        return {
          data: { view, facts },
          weddingId: firstWeddingId,
          couple: null,
        };
      }
      case 'COUPLE': {
        const wedding = await this.weddings.findById(scopeId);
        if (!wedding || !['INQUIRY', 'BOOKED'].includes(wedding.status))
          return null;
        // Pasada la boda ya no hay nada que empezar.
        if (
          wedding.date &&
          wedding.date.toISOString().slice(0, 10) < localDate(now)
        )
          return null;
        const [facts, user] = await Promise.all([
          this.repo.coupleFacts(scopeId),
          this.actors.findUser(actor.userId),
        ]);
        const partner = wedding.couple.find((c) => c.id !== actor.userId);
        return {
          data: { view, facts },
          weddingId: scopeId,
          couple: {
            welcome: !seen.includes(WELCOME_STEP),
            partnerName: partnerNames(wedding, user?.firstName ?? null).partner,
            partnerEmail: partner?.email ?? null,
            partnerEntered: !!partner?.lastLoginAt,
          },
        };
      }
    }
  }
}

/** Sobre qué tiene pasos: la organización, sus fincas (si las lleva)… */
function scopesOf(actor: WeddingActor, view: OnboardingView): string[] {
  switch (view) {
    case 'PLANNER':
      return actor.planner.read ? [ORG_SCOPE] : [];
    case 'VENUE':
      return actor.venues
        .filter((v) => v.role === 'MANAGER')
        .map((v) => v.venueId);
    case 'CATERER':
      return actor.catererIds ?? [];
    case 'COUPLE':
      return actor.coupleWeddingIds;
  }
}
