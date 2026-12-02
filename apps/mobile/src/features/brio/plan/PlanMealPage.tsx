import { useEffect, useRef, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { IonContent, IonPage, useIonViewWillEnter } from '@ionic/react';
import { toast } from '@/lib/toast';
import { brioApi, isApiError, type Food } from '../api';
import { formatNumber } from '../format';
import { QUICK_FACTORS, factorLabel } from '../food/portion';
import { FoodIcon } from '../ui/food-icons';
import { Icon, SearchField } from '../ui/kit';
import { PATHS } from '../ui/paths';
import { FoodTray, type TrayItem } from '../sheets/FoodTray';
import { useDragDismissKeyboard } from '../sheets/keyboard-dismiss';
import { MEAL_LABEL, menuApi, type AddPlannedBody, type Meal } from './menu.api';
import { dayFull, dayNumber } from './plan-labels';
import { isPlanMeal, planMealKcal, portionGrams, type PlanPortion } from './plan-meal';
import '../sheets/sheets.css';
import './plan.css';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const portionOk = (f: Food, p: PlanPortion) => (p.servingId ? p.quantity >= 0.25 : p.quantity >= 1) && portionGrams(f, p) > 0;
const SEARCH_DEBOUNCE_MS = 250;
const MAX_GRAMS = 3000;
/** Lo que cabe en una comida (MAX_PLANNED_PER_MEAL en la API). */
const MAX_ITEMS = 12;

const MEAL_ARTICLE: Record<Meal, string> = {
  BREAKFAST: 'el desayuno',
  LUNCH: 'la comida',
  SNACK: 'la merienda',
  DINNER: 'la cena',
};

/** La ración con la que se cuenta: la por defecto, o la primera. */
const unitOf = (food: Food) => food.servings.find((x) => x.isDefault) ?? food.servings[0] ?? null;

/** Ración de partida al elegir un alimento: una ración, o 100 g si no tiene. */
function firstPortion(food: Food): PlanPortion {
  const s = unitOf(food);
  return s ? { servingId: s.id, quantity: 1 } : { servingId: null, quantity: 100 };
}

/** «1 ración · 300 g» o «100 g». */
function servingLine(f: Food): string {
  const s = unitOf(f);
  const unit = f.isLiquid ? 'ml' : 'g';
  return s ? `${s.label} · ${formatNumber(Math.round(s.grams))} ${unit}` : `100 ${unit}`;
}

/** Cierra el teclado. */
function dismissKeyboard() {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement) el.blur();
}

/** Un alimento elegido, con su ración. */
interface Chosen {
  food: Food;
  portion: PlanPortion;
  /** Ración con la que se cuentan ½ · 1 · 1½ · 2 (si tiene varias, se elige). */
  unitId: string | null;
  /** Texto del campo de gramos, para poder borrarlo entero mientras se escribe. */
  gramsText: string;
}

/** Un plato puesto a mano: nombre y kcal. */
interface ManualItem {
  key: string;
  name: string;
  kcal: number;
}

/**
 * Poner cosas en una comida del menú de un día (lienzo «Menú · Añadir al
 * menú»). Igual que «Añadir comida»: se eligen varias (recetas tuyas, cualquier
 * alimento o platos a mano), cada una con su ración ½ · 1 · 1½ · 2 · g, y la
 * barra de abajo las suma y las pone todas de una vez (todas o ninguna). Lo
 * que pongas sustituye al plato sugerido de esa comida.
 */
export default function PlanMealPage() {
  const history = useHistory();
  const params = useParams<{ day: string; meal: string }>();
  const day = DAY_RE.test(params.day) ? params.day : null;
  const meal = isPlanMeal(params.meal?.toUpperCase()) ? (params.meal.toUpperCase() as Meal) : null;

  const [recipes, setRecipes] = useState<Food[] | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Food[] | null>(null);
  const [focused, setFocused] = useState(false);
  const [chosen, setChosen] = useState<Record<string, Chosen>>({});
  const [manualItems, setManualItems] = useState<ManualItem[]>([]);
  const [manualName, setManualName] = useState('');
  const [manualKcal, setManualKcal] = useState('');
  const [trayOpen, setTrayOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Al pasar a gramos el campo aún no existe: se enfoca en cuanto aparece. */
  const [focusGrams, setFocusGrams] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const contentRef = useRef<HTMLIonContentElement | null>(null);
  const dragDismiss = useDragDismissKeyboard();

  useIonViewWillEnter(() => {
    brioApi
      .recipes()
      .then(setRecipes)
      .catch(() => setRecipes([]));
  });

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    const timer = window.setTimeout(() => {
      brioApi
        .searchFoods(q)
        .then(setResults)
        .catch(() => setResults([]));
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!focusGrams) return;
    const input = document.getElementById(`gramos-${focusGrams}`);
    if (input instanceof HTMLInputElement) {
      input.focus();
      input.select();
    }
    setFocusGrams(null);
  }, [focusGrams]);

  const count = Object.keys(chosen).length + manualItems.length;
  // Sin nada elegido no hay lista que enseñar.
  useEffect(() => {
    if (count === 0) setTrayOpen(false);
  }, [count]);

  const back = () => (history.length > 1 ? history.goBack() : history.replace('/tabs/comida'));

  if (!day || !meal) {
    return (
      <IonPage>
        <IonContent>
          <div className="rk-sheet plan-sheet planmeal">
            <div className="rk-sheetbar">
              <button type="button" className="rk-textbtn" onClick={back}>
                Cerrar
              </button>
              <span className="rk-sheetbar__title">Menú</span>
              <span />
            </div>
            <p className="rk-note">Ese día o esa comida no existen.</p>
          </div>
        </IonContent>
      </IonPage>
    );
  }

  const full = dayFull(day);
  const dayShort = `${full.charAt(0).toUpperCase()}${full.slice(1, 3)} ${dayNumber(day)}`;
  const context = `${MEAL_LABEL[meal]} · ${full.slice(0, 3)} ${dayNumber(day)}`;
  const searchMode = focused || query.trim().length > 0;
  const full12 = count >= MAX_ITEMS;

  function toggle(f: Food) {
    setChosen((c) => {
      const next = { ...c };
      if (next[f.id]) delete next[f.id];
      else {
        if (count >= MAX_ITEMS) {
          toast.info(`Caben ${MAX_ITEMS} cosas por comida`);
          return c;
        }
        const portion = firstPortion(f);
        next[f.id] = {
          food: f,
          portion,
          unitId: unitOf(f)?.id ?? null,
          gramsText: String(Math.round(portionGrams(f, portion))),
        };
      }
      return next;
    });
  }

  const update = (id: string, patch: Partial<Chosen>) =>
    setChosen((c) => (c[id] ? { ...c, [id]: { ...c[id], ...patch } } : c));

  const kcalNum = Number(manualKcal.replace(',', '.'));
  const manualOk =
    manualName.trim().length >= 2 && manualKcal.trim() !== '' && Number.isFinite(kcalNum) && kcalNum >= 0 && kcalNum <= 5000;
  function addManual() {
    if (!manualOk) return;
    if (count >= MAX_ITEMS) {
      toast.info(`Caben ${MAX_ITEMS} cosas por comida`);
      return;
    }
    setManualItems((m) => [...m, { key: `m${Date.now()}`, name: manualName.trim(), kcal: Math.round(kcalNum) }]);
    setManualName('');
    setManualKcal('');
    dismissKeyboard();
  }

  /** Lo elegido, en el orden en que se eligió, para la barra, la lista y la API. */
  const picked = Object.values(chosen);
  const allOk = picked.every((c) => portionOk(c.food, c.portion));
  const trayItems: TrayItem[] = [
    ...picked.map((c) => {
      const g = portionGrams(c.food, c.portion);
      return {
        key: c.food.id,
        foodId: c.food.id,
        name: c.food.name,
        quantityG: g,
        kcal: planMealKcal(c.food, c.portion),
        proteinG: (c.food.proteinPer100G * g) / 100,
        carbsG: (c.food.carbsPer100G * g) / 100,
        fatG: (c.food.fatPer100G * g) / 100,
      };
    }),
    ...manualItems.map((m) => ({ key: m.key, foodId: null, name: m.name, quantityG: 0, kcal: m.kcal, proteinG: 0, carbsG: 0, fatG: 0 })),
  ];
  const total = trayItems.reduce((s, i) => s + i.kcal, 0);

  function remove(key: string) {
    if (chosen[key]) setChosen((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== key)));
    else setManualItems((m) => m.filter((x) => x.key !== key));
  }

  async function save() {
    if (!day || !meal || count === 0 || !allOk) return;
    const items: AddPlannedBody[] = [
      ...picked.map((c) => ({
        foodId: c.food.id,
        ...(c.portion.servingId ? { servingId: c.portion.servingId } : {}),
        quantity: c.portion.quantity,
      })),
      ...manualItems.map((m) => ({ customName: m.name, kcal: m.kcal })),
    ];
    setSaving(true);
    try {
      await menuApi.addItems(day, meal, items);
      const what = trayItems.length === 1 ? `${trayItems[0].name} en el menú` : `${trayItems.length} cosas en el menú`;
      toast.success(what, `${MEAL_LABEL[meal]} del ${full} ${dayNumber(day)}`);
      back();
    } catch (e) {
      toast.error('No se pudo añadir', isApiError(e) ? e.message : undefined);
      setSaving(false);
    }
  }

  const row = (f: Food) => {
    const c = chosen[f.id];
    const on = !!c;
    const portion = c?.portion ?? firstPortion(f);
    const kcal = planMealKcal(f, portion);
    const u = f.isLiquid ? 'ml' : 'g';
    return (
      <li key={f.id} className={`addfood__row${on ? ' is-on' : ''}`}>
        <div className="addfood__row-line">
          <FoodIcon name={f.name} size={40} shape={f.source === 'USER' ? 'square' : 'circle'} />
          <span className="rk-row__main">
            <span className="rk-row__title">{f.brand ? `${f.name} (${f.brand})` : f.name}</span>
            <span className="rk-row__sub">
              {on ? `${formatNumber(Math.round(portionGrams(f, portion)))} ${u} · ${formatNumber(kcal)} kcal` : servingLine(f)}
            </span>
          </span>
          {on ? null : <span className="addfood__row-kcal">{formatNumber(kcal)} kcal</span>}
          <button
            type="button"
            className="rk-iconbtn addfood__toggle"
            aria-pressed={on}
            aria-label={`${on ? 'Quitar' : 'Añadir'} ${f.name}`}
            disabled={!on && full12}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggle(f)}
          >
            {on ? (
              <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="11" fill="currentColor" />
                <path d={PATHS.check} fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <Icon d={PATHS.plusCircle} size={26} stroke={1.8} />
            )}
          </button>
        </div>
        {c ? (
          <PortionEditor
            chosen={c}
            onChange={(patch) => update(f.id, patch)}
            onGrams={() => setFocusGrams(f.id)}
          />
        ) : null}
      </li>
    );
  };

  const list = results ?? recipes ?? [];
  const mine = results ? list.filter((f) => f.source === 'USER') : list;
  const catalog = results ? list.filter((f) => f.source !== 'USER') : [];

  return (
    <IonPage>
      <IonContent ref={contentRef} {...dragDismiss}>
        <div className="rk-sheet plan-sheet planmeal">
          {searchMode ? null : (
            <>
              <div className="rk-sheetbar">
                <button type="button" className="rk-textbtn" onClick={back}>
                  Cancelar
                </button>
                <span className="rk-sheetbar__title">Añadir al menú</span>
                <span />
              </div>
              <header className="addfood__ctx">
                <span className="addfood__meal-name">{MEAL_LABEL[meal]}</span>
                <div className="addfood__ctx-row">
                  <span className="addfood__day">
                    <Icon d={PATHS.calendar} size={16} stroke={2} />
                    {dayShort}
                  </span>
                </div>
                <p className="planmeal__info">
                  <Icon d="M12 3a9 9 0 1 0 .01 0M12 11v5M12 8h.01" size={16} stroke={2} />
                  Sustituye al plato sugerido. Se apunta en tu diario cuando lo marques como comido.
                </p>
              </header>
            </>
          )}

          <div className="rk-search-row">
            <SearchField
              label="Buscar alimento o receta"
              placeholder="Busca un alimento o receta"
              value={query}
              onChange={setQuery}
              inputRef={searchRef}
              className={searchMode ? 'is-active' : undefined}
              onFocus={() => {
                setFocused(true);
                void contentRef.current?.scrollToTop(0);
              }}
              onBlur={() => setFocused(false)}
            />
            {searchMode ? (
              <button
                type="button"
                className="rk-textbtn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQuery('');
                  setFocused(false);
                  searchRef.current?.blur();
                }}
              >
                Cancelar
              </button>
            ) : null}
          </div>
          {searchMode ? <p className="planmeal__ctxline planmeal__ctxline--left">Añadiendo a {context}</p> : null}

          {mine.length > 0 ? (
            <section aria-label={results ? 'Tuyos' : 'Tus recetas'}>
              <h2 className="addfood__group">{results ? 'Tuyos' : 'Tus recetas'}</h2>
              <ul className="addfood__rows">{mine.map(row)}</ul>
            </section>
          ) : null}
          {catalog.length > 0 ? (
            <section aria-label="Alimentos">
              <h2 className="addfood__group">Alimentos</h2>
              <ul className="addfood__rows">{catalog.map(row)}</ul>
            </section>
          ) : null}
          {list.length === 0 ? (
            <p className="rk-note">
              {results
                ? `Nada con «${query.trim()}». Ponlo a mano abajo.`
                : recipes === null
                  ? 'Cargando…'
                  : 'Aún no tienes recetas. Busca cualquier alimento arriba.'}
            </p>
          ) : null}

          <section aria-labelledby="amano">
            <h2 id="amano" className="addfood__group">
              ¿No está? Ponlo a mano
            </h2>
            <div className="planmeal__qty">
              <label className="planmeal__field">
                <span>Plato</span>
                <input
                  className="planmeal__text"
                  value={manualName}
                  maxLength={200}
                  placeholder={query.trim() || 'Menú del día'}
                  enterKeyHint="next"
                  onFocus={() => {
                    if (!manualName && query.trim()) setManualName(query.trim());
                  }}
                  onChange={(e) => setManualName(e.target.value)}
                />
              </label>
              <label className="planmeal__field">
                <span>Kcal</span>
                <span className="addfood__kcal planmeal__grams">
                  <input
                    inputMode="numeric"
                    enterKeyHint="done"
                    placeholder="0"
                    value={manualKcal}
                    onChange={(e) => setManualKcal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') addManual();
                    }}
                  />
                  <span aria-hidden="true">kcal</span>
                </span>
              </label>
              <button
                type="button"
                className="rk-btn rk-btn--soft planmeal__manual-add"
                disabled={!manualOk || full12}
                onMouseDown={(e) => e.preventDefault()}
                onClick={addManual}
              >
                <Icon d={PATHS.plus} size={18} stroke={2.4} />
                Añadir a la lista
              </button>
            </div>
          </section>
        </div>
      </IonContent>

      {trayOpen ? (
        <>
          <div className="addfood__tray-scrim" onClick={() => setTrayOpen(false)} />
          <FoodTray title={`Vas a poner en ${MEAL_ARTICLE[meal]}`} items={trayItems} onRemove={remove} onClear={() => {
            setChosen({});
            setManualItems([]);
          }} />
        </>
      ) : null}

      <div className="addfood__bar">
        <button
          type="button"
          className="addfood__bar-summary"
          aria-expanded={trayOpen}
          aria-label={
            count
              ? `${count === 1 ? '1 cosa' : `${count} cosas`}, ${formatNumber(total)} kcal. ${trayOpen ? 'Ocultar' : 'Ver'} la lista`
              : 'Elige lo que vas a comer'
          }
          disabled={count === 0}
          onClick={() => setTrayOpen((v) => !v)}
        >
          {count ? (
            <span className="addfood__bar-icons" aria-hidden="true">
              {trayItems.slice(0, 2).map((it, idx) => (
                <FoodIcon key={it.key} name={it.name} size={30} style={{ marginLeft: idx ? -10 : 0, border: '2px solid #FFFFFF' }} />
              ))}
            </span>
          ) : null}
          <span className="rk-row__main">
            <span className="addfood__bar-count">{count ? `${formatNumber(total)} kcal` : 'Elige lo que vas a comer'}</span>
            <span className="rk-row__sub addfood__bar-sub">
              {count ? (count === 1 ? '1 cosa' : `${count} cosas`) : 'Puedes poner varias'}
            </span>
          </span>
          {count ? (
            <span className={`addfood__bar-chevron${trayOpen ? ' is-open' : ''}`} aria-hidden="true">
              <Icon d={PATHS.up} size={16} stroke={2.4} />
            </span>
          ) : null}
        </button>
        <button
          type="button"
          className="rk-btn"
          disabled={saving || count === 0 || !allOk}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void save()}
        >
          {saving ? 'Añadiendo…' : 'Añadir al menú'}
        </button>
      </div>
    </IonPage>
  );
}

/**
 * Ración de un alimento elegido, dentro de su fila: ½ · 1 · 1½ · 2 · g, la
 * medida si tiene varias y, en gramos, el campo para escribirlos.
 */
function PortionEditor({
  chosen,
  onChange,
  onGrams,
}: {
  chosen: Chosen;
  onChange: (patch: Partial<Chosen>) => void;
  onGrams: () => void;
}) {
  const { food, portion, unitId, gramsText } = chosen;
  const unit = food.servings.find((s) => s.id === unitId) ?? null;
  const u = food.isLiquid ? 'ml' : 'g';
  const inGrams = portion.servingId === null;
  const grams = portionGrams(food, portion);
  const setGrams = (text: string) => {
    const n = Number(text.replace(',', '.'));
    onChange({
      gramsText: text,
      portion: { servingId: null, quantity: Number.isFinite(n) ? Math.min(MAX_GRAMS, Math.max(0, Math.round(n))) : 0 },
    });
  };
  return (
    <div className="planmeal__edit">
      {unit ? (
        <div className="addfood__portions planmeal__portions" role="radiogroup" aria-label={`Ración de ${food.name}`}>
          {QUICK_FACTORS.map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={portion.servingId === unit.id && portion.quantity === f}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onChange({ portion: { servingId: unit.id, quantity: f }, gramsText: String(Math.round(unit.grams * f)) })}
            >
              {f === 1 ? '1' : f === 2 ? '2' : factorLabel(f)}
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={inGrams}
            aria-label={food.isLiquid ? 'En mililitros' : 'En gramos'}
            onClick={() => {
              if (!inGrams) setGrams(String(Math.round(grams)));
              onGrams();
            }}
          >
            {u}
          </button>
        </div>
      ) : null}
      {food.servings.length > 1 ? (
        <label className="planmeal__field">
          <span>Medida</span>
          <select
            value={unitId ?? ''}
            onChange={(e) => {
              const s = food.servings.find((x) => x.id === e.target.value);
              if (s) onChange({ unitId: s.id, portion: { servingId: s.id, quantity: 1 }, gramsText: String(Math.round(s.grams)) });
            }}
          >
            {food.servings.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} ({formatNumber(Math.round(s.grams))} {u})
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {inGrams ? (
        <label className="planmeal__field">
          <span>{food.isLiquid ? 'Mililitros' : 'Gramos'}</span>
          <span className="addfood__kcal planmeal__grams">
            <input
              id={`gramos-${food.id}`}
              inputMode="numeric"
              enterKeyHint="done"
              value={gramsText}
              onChange={(e) => setGrams(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') dismissKeyboard();
              }}
            />
            <span aria-hidden="true">{u}</span>
          </span>
        </label>
      ) : null}
    </div>
  );
}
