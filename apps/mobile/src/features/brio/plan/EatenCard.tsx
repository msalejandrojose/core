import type { BrioProfile, DaySummary, MealType } from '../api';
import { MEAL_ORDER, formatKcal, formatNumber, mealLabel, ratio } from '../format';
import { Icon } from '../ui/kit';
import { PATHS } from '../ui/paths';

interface EatenCardProps {
  /** El diario de ese día (`GET /brio/day`, el mismo que Hoy). */
  summary: DaySummary;
  profile: BrioProfile | null;
  /** Abre «Añadir comida» en ese día (y en esa comida, si se toca una). */
  onAdd: (meal?: MealType) => void;
}

const g = (n: number) => formatNumber(Math.round(n));

/**
 * Lo que has comido de verdad el día elegido en Comida: las kcal frente a tu
 * objetivo, los macros y cada comida con lo que apuntaste. Son los mismos
 * números que en Hoy (objetivo + la parte del entreno que cuenta), para que
 * las dos pantallas digan lo mismo.
 */
export function EatenCard({ summary, profile, onAdd }: EatenCardProps) {
  const t = summary.totals;
  const available = t.kcalTarget !== null ? t.kcalTarget + t.kcalBurnedCounted : null;
  const macros = [
    { name: 'Proteína', value: t.proteinG, target: profile?.proteinTargetG ?? null },
    { name: 'Hidratos', value: t.carbsG, target: profile?.carbsTargetG ?? null },
    { name: 'Grasas', value: t.fatG, target: profile?.fatTargetG ?? null },
  ];
  const byMeal = MEAL_ORDER.map((meal) => {
    const entries = summary.meals.filter((e) => e.mealType === meal);
    return {
      meal,
      entries,
      kcal: entries.reduce((s, e) => s + e.kcal, 0),
      proteinG: entries.reduce((s, e) => s + e.proteinG, 0),
    };
  }).filter((m) => m.entries.length);

  return (
    <section aria-label="Lo que has comido" className="diet__card eaten">
      <div className="eaten__head">
        <span className="diet__card-day">Lo que has comido</span>
        {t.kcalRemaining !== null ? (
          <span className={`eaten__left${t.kcalRemaining < 0 ? ' is-over' : ''}`}>
            {t.kcalRemaining >= 0 ? `Quedan ${formatKcal(t.kcalRemaining)} kcal` : `${formatKcal(-t.kcalRemaining)} kcal de más`}
          </span>
        ) : null}
      </div>
      <div className="diet__total">
        <span>
          <span className="diet__total-n">{formatKcal(t.kcalIn)}</span>
          {available !== null ? <span className="rk-row__sub"> de {formatKcal(available)} kcal</span> : <span className="rk-row__sub"> kcal</span>}
        </span>
      </div>
      <div className="eaten__bar" aria-hidden="true">
        <div style={{ width: `${ratio(t.kcalIn, available) * 100}%` }} />
      </div>
      {t.kcalBurnedCounted > 0 ? (
        <span className="rk-row__sub">Incluye {formatKcal(t.kcalBurnedCounted)} kcal de entreno, como en Hoy</span>
      ) : null}

      <div className="eaten__macros" aria-label="Macros comidos">
        {macros.map((m) => (
          <div key={m.name} className={`eaten__macro${m.target && m.value > m.target * 1.05 ? ' is-over' : ''}`}>
            <span className="eaten__macro-name">{m.name}</span>
            <div className="eaten__macro-bar" aria-hidden="true">
              <div style={{ width: `${ratio(m.value, m.target) * 100}%` }} />
            </div>
            <span className="eaten__macro-value">
              {g(m.value)}
              <span>{m.target ? ` / ${g(m.target)} g` : ' g'}</span>
            </span>
          </div>
        ))}
      </div>

      {byMeal.length ? (
        <ul className="eaten__meals" aria-label="Comidas apuntadas">
          {byMeal.map((m) => (
            <li key={m.meal} className="eaten__meal">
              <button type="button" className="eaten__meal-head" onClick={() => onAdd(m.meal)} aria-label={`Añadir algo más a ${mealLabel(m.meal).toLowerCase()}`}>
                <span className="eaten__meal-name">{mealLabel(m.meal)}</span>
                <span className="eaten__meal-kcal">
                  {formatKcal(m.kcal)} kcal · {g(m.proteinG)} g prot.
                </span>
                <span className="eaten__meal-plus" aria-hidden="true">
                  <Icon d={PATHS.plus} size={16} stroke={2.4} />
                </span>
              </button>
              <ul className="eaten__items">
                {m.entries.map((e) => (
                  <li key={e.id} className="eaten__item">
                    <span className="eaten__item-name">{e.name}</span>
                    <span className="eaten__item-sub">
                      {g(e.quantityG)} g · {formatKcal(e.kcal)} kcal
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : (
        <span className="rk-row__sub">Aún no has apuntado nada este día.</span>
      )}

      <button type="button" className="diet__action eaten__add" onClick={() => onAdd()}>
        + Añadir lo que has comido
      </button>
    </section>
  );
}
