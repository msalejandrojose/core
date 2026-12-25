import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Pill } from '../components/kit';
import { changeKey, type DeliveryChange, type DeliveryKind } from './api';

/** Con más filas que estas, se pliega. */
const SHORT = 6;
/** Varios con el mismo cambio van juntos: "26 personas: Olivar → Vegetariano". */
const TOGETHER = 3;

/** Lo nuevo arriba y lo que deja de hacer falta al final. */
function groupChanges(
  kind: DeliveryKind,
  changes: DeliveryChange[],
  isNew: (c: DeliveryChange) => boolean,
): DeliveryChange[][] {
  const groups = new Map<string, DeliveryChange[]>();
  for (const c of changes) {
    // Las alergias, y quien las tiene, siempre de una en una.
    const alone = kind === 'ALLERGIES' || !!c.diet || isNew(c);
    const key = alone ? changeKey(c) : JSON.stringify([c.before, c.after]);
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const rank = (g: DeliveryChange[]) =>
    isNew(g[0]) ? 0 : g[0].type === 'REMOVED' ? 3 : g[0].diet ? 1 : 2;
  return [...groups.values()]
    .flatMap((g) => (g.length >= TOGETHER ? [g] : g.map((c) => [c])))
    .sort((a, b) => rank(a) - rank(b));
}

/** Qué ha cambiado, con lo que ya había leído (`read`) para marcar lo nuevo. */
export function ChangeList({
  kind,
  changes,
  read,
}: {
  kind: DeliveryKind;
  changes: DeliveryChange[];
  read: Set<string> | null;
}) {
  const [all, setAll] = useState(false);
  const isNew = (c: DeliveryChange) => !!read && !read.has(changeKey(c));
  const groups = groupChanges(kind, changes, isNew);
  const shown = all ? groups : groups.slice(0, SHORT);
  return (
    <>
      <ul className="flex flex-col gap-3 text-sm">
        {shown.map((g) => (
          <li key={changeKey(g[0])}>
            {g.length > 1 ? (
              <span className="font-semibold">{g.length} personas</span>
            ) : (
              <>
                <span className="font-semibold">{g[0].label}</span>
                <span className="text-body">
                  {[g[0].group, g[0].table]
                    .filter(Boolean)
                    .map((x) => ` · ${x}`)}
                </span>
              </>
            )}
            {isNew(g[0]) && (
              <Pill tone="plum" className="ml-2">
                Acaba de llegar
              </Pill>
            )}
            <div>
              {g[0].before && <>Antes: {g[0].before} → </>}
              Ahora: <strong>{g[0].after}</strong>
            </div>
            {g.length > 1 && (
              <div className="text-body">
                {g.map((c) => c.label).join(', ')}
              </div>
            )}
            {g[0].diet && (
              <div className="text-destructive font-semibold">
                Ojo, alergias o dieta: {g[0].diet}
              </div>
            )}
          </li>
        ))}
      </ul>
      {groups.length > SHORT && (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all ? 'Ver menos' : `Ver los ${changes.length} cambios`}
        </Button>
      )}
    </>
  );
}
