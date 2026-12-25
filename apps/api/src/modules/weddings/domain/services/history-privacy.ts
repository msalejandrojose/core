// Borrar a una persona también del historial. La línea se queda, porque dice
// quién hizo qué y cuándo, pero sin su nombre ni sus datos.

import type { ChangeRole } from './history';

export interface ChangeText {
  id: string;
  actorName: string;
  role: ChangeRole;
  action: string;
  before: string | null;
  after: string | null;
}

const SOMEONE = 'una persona borrada';
const RENAMED = 'cambió el nombre de ';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Las líneas que hay que cambiar, ya sin la persona. `changes` va de la más
 * nueva a la más antigua: así se siguen los nombres que tuvo antes. `others`
 * son los demás invitados, para no confundir a «Leo» con «Leo García».
 */
export function forgetPerson(
  changes: ChangeText[],
  person: { name: string; group: string | null },
  others: string[],
): Omit<ChangeText, 'role'>[] {
  const names = new Set([person.name]);
  for (const c of changes)
    if (c.action.startsWith(RENAMED) && c.before && names.has(c.after ?? ''))
      names.add(c.before);
  if (person.group) names.add(person.group);

  const words = [...new Set([...names, ...others])]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map(escape);
  const mention = new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${words.join('|')})(?![\\p{L}\\p{N}])`,
    'gu',
  );
  const hide = (text: string) =>
    text.replace(mention, (m) => (names.has(m) ? SOMEONE : m));

  return changes.flatMap(({ role, ...c }) => {
    const action = hide(c.action);
    // Si la línea va de esa persona, el antes y el después son datos suyos.
    const about = action !== c.action;
    const next = {
      id: c.id,
      actorName:
        role === 'GUEST' && hide(c.actorName) !== c.actorName
          ? 'Un invitado'
          : c.actorName,
      action,
      before: about || c.before === null ? null : hide(c.before),
      after: about || c.after === null ? null : hide(c.after),
    };
    const same =
      next.actorName === c.actorName &&
      next.action === c.action &&
      next.before === c.before &&
      next.after === c.after;
    return same ? [] : [next];
  });
}
