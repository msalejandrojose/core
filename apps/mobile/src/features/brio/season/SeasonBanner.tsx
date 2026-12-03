import type { Season } from '../api';
import { FoodIcon } from '../ui/food-icons';
import { FOOD_ICONS, type FoodIconKey } from '../ui/food-icons.data';
import { seasonStyle, seasonWhen } from './season';
import { SeasonFx } from './SeasonFx';

function iconKey(icon: string): FoodIconKey {
  return icon in FOOD_ICONS ? (icon as FoodIconKey) : 'plate';
}

/**
 * Aviso de temporada en Comida: qué se come estos días (turrón y cordero en
 * Navidad, torrijas en Semana Santa…) con su animación de fondo. Al tocarlo se
 * abre «Añadir comida», que empieza por esos platos.
 */
export function SeasonBanner({ season, today, onOpen }: { season: Season; today: string; onOpen: () => void }) {
  const foods = season.foods.slice(0, 5);
  return (
    <button
      type="button"
      className={`season-banner${season.kind === 'season' ? ' is-season' : ''}`}
      style={seasonStyle(season)}
      aria-label={`${season.title}. ${season.blurb}. Añadir algo típico`}
      onClick={onOpen}
    >
      <SeasonFx code={season.code} />
      <FoodIcon icon={iconKey(season.icon)} size={season.kind === 'season' ? 44 : 52} />
      <span className="season-banner__main">
        <span className="season-banner__when">{seasonWhen(season, today)}</span>
        <span className="season-banner__title">{season.title}</span>
        <span className="season-banner__blurb">{season.blurb}</span>
        {foods.length > 0 && season.kind === 'festivity' ? (
          <span className="season-banner__foods" aria-hidden="true">
            {foods.map((f) => (
              <FoodIcon key={f.id} name={f.name} size={30} />
            ))}
          </span>
        ) : null}
      </span>
      <span className="season-banner__go" aria-hidden="true">
        Añadir
      </span>
    </button>
  );
}
