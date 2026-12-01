import type { ActivitySession } from '../entities/activity-session.entity';

/** Margen para dar por «el mismo entreno» a dos sesiones casi a la misma hora. */
export const DUPLICATE_SLACK_MS = 15 * 60_000;

export interface DuplicateGroup {
  /** Sesiones que parecen la misma, de la más antigua a la más reciente. */
  sessions: ActivitySession[];
  /** La que conviene conservar (la más completa). */
  keepId: string;
}

const startMs = (s: ActivitySession) => s.startedAt.getTime();
const endMs = (s: ActivitySession) => startMs(s) + s.durationSec * 1000;

/** ¿Pueden ser la misma sesión? Mismo tipo de actividad (o ambas de fuerza) y a la vez. */
export function looksSame(a: ActivitySession, b: ActivitySession): boolean {
  const sameKind =
    a.activityTypeId === b.activityTypeId ||
    (a.kind === 'STRENGTH' && b.kind === 'STRENGTH');
  if (!sameKind) return false;
  return (
    startMs(a) < endMs(b) + DUPLICATE_SLACK_MS &&
    startMs(b) < endMs(a) + DUPLICATE_SLACK_MS
  );
}

/** Cuánta información trae una sesión: la que más tiene es la que se queda. */
export function completeness(s: ActivitySession): number {
  const working = s.sets.filter((x) => !x.isWarmup).length;
  return (
    working * 10 +
    s.sets.length +
    (s.avgHeartRate ? 3 : 0) +
    (s.distanceM ? 2 : 0) +
    (s.rpe ? 2 : 0) +
    (s.notes ? 1 : 0) +
    (s.source === 'MANUAL' ? 0 : 1)
  );
}

export function pickToKeep(sessions: ActivitySession[]): ActivitySession {
  return [...sessions].sort(
    (a, b) => completeness(b) - completeness(a) || startMs(a) - startMs(b),
  )[0];
}

/** Agrupa las sesiones que parecen repetidas (grupos de 2 o más). */
export function findDuplicateGroups(
  sessions: ActivitySession[],
): DuplicateGroup[] {
  const sorted = [...sessions].sort((a, b) => startMs(a) - startMs(b));
  const parent = sorted.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  for (let i = 0; i < sorted.length; i += 1)
    for (let j = i + 1; j < sorted.length; j += 1) {
      // Ordenadas: si la siguiente ya empieza después del margen, ninguna más solapa.
      if (startMs(sorted[j]) > endMs(sorted[i]) + DUPLICATE_SLACK_MS) break;
      if (looksSame(sorted[i], sorted[j])) parent[root(j)] = root(i);
    }
  const groups = new Map<number, ActivitySession[]>();
  sorted.forEach((s, i) => {
    const r = root(i);
    groups.set(r, [...(groups.get(r) ?? []), s]);
  });
  return [...groups.values()]
    .filter((g) => g.length > 1)
    .map((g) => ({ sessions: g, keepId: pickToKeep(g).id }))
    .sort((a, b) => startMs(b.sessions[0]) - startMs(a.sessions[0]));
}

/** Campos que, si la que se queda no los tiene, se copian de las que se quitan. */
export const MERGEABLE_FIELDS = [
  'avgHeartRate',
  'maxHeartRate',
  'distanceM',
  'elevationGainM',
  'cadence',
  'rpe',
  'zoneSeconds',
  'effort',
] as const;
