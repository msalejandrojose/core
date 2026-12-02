import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { IonContent, IonPage, useIonViewWillEnter } from '@ionic/react';
import { toast } from '@/lib/toast';
import { brioApi, isApiError, type Food } from '../api';
import { formatNumber } from '../format';
import { QUICK_FACTORS, factorLabel } from '../food/portion';
import { FoodIcon } from '../ui/food-icons';
import { FloatingSave, Icon, SearchField } from '../ui/kit';
import { PATHS } from '../ui/paths';
import { useDragDismissKeyboard } from '../sheets/keyboard-dismiss';
import { MEAL_LABEL, menuApi, type Meal } from './menu.api';
import { dayFull, dayNumber } from './plan-labels';
import { isPlanMeal, planMealKcal, portionGrams, type PlanPortion } from './plan-meal';
import '../sheets/sheets.css';
import './plan.css';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const portionGramsOk = (f: Food, p: PlanPortion) => (p.servingId ? p.quantity >= 0.25 : p.quantity >= 1) && portionGrams(f, p) > 0;
const SEARCH_DEBOUNCE_MS = 250;
const MAX_GRAMS = 3000;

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

/**
 * Poner algo en una comida del menú de un día (lienzo «Menú · Añadir al
 * menú»): una receta tuya, cualquier alimento del catálogo o, si no está, un
 * plato a mano con sus kcal. Mismo lenguaje que «Añadir comida»: buscador que
 * se pliega al escribir, filas con dibujo y la ración con ½ · 1 · 1½ · 2 · g.
 * Lo que pongas sustituye al plato sugerido de esa comida.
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
  const [picked, setPicked] = useState<Food | null>(null);
  /** Ración con la que se cuentan ½ · 1 · 1½ · 2 (si el alimento tiene varias, se elige). */
  const [unitId, setUnitId] = useState<string | null>(null);
  const [portion, setPortion] = useState<PlanPortion>({ servingId: null, quantity: 100 });
  /** Texto del campo de gramos, para poder borrarlo entero mientras se escribe. */
  const [gramsText, setGramsText] = useState('');
  const [manual, setManual] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualKcal, setManualKcal] = useState('');
  const [saving, setSaving] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const gramsRef = useRef<HTMLInputElement | null>(null);
  const contentRef = useRef<HTMLIonContentElement | null>(null);
  const dragDismiss = useDragDismissKeyboard();
  /** Al pasar a gramos el campo aún no existe: se enfoca en cuanto aparece. */
  const [focusGrams, setFocusGrams] = useState(false);

  useEffect(() => {
    if (!focusGrams) return;
    gramsRef.current?.focus();
    gramsRef.current?.select();
    setFocusGrams(false);
  }, [focusGrams]);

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
  const toTop = () => void contentRef.current?.scrollToTop(0);

  function pick(f: Food) {
    dismissKeyboard();
    setPicked(f);
    setUnitId(unitOf(f)?.id ?? null);
    const p = firstPortion(f);
    setPortion(p);
    setGramsText(String(Math.round(portionGrams(f, p))));
    toTop();
  }

  function openManual() {
    dismissKeyboard();
    setManualName(query.trim());
    setManualKcal('');
    setManual(true);
    toTop();
  }

  /** Vuelve a la lista sin perder lo buscado. */
  function backToList() {
    setPicked(null);
    setManual(false);
  }

  async function save(body: Parameters<typeof menuApi.addItem>[2], ok: string) {
    if (!day || !meal) return;
    setSaving(true);
    try {
      await menuApi.addItem(day, meal, body);
      toast.success(ok, `${MEAL_LABEL[meal]} del ${full} ${dayNumber(day)}`);
      back();
    } catch (e) {
      toast.error('No se pudo añadir', isApiError(e) ? e.message : undefined);
      setSaving(false);
    }
  }

  const addPicked = () =>
    picked &&
    save(
      { foodId: picked.id, ...(portion.servingId ? { servingId: portion.servingId } : {}), quantity: portion.quantity },
      `${picked.name} en el menú`,
    );

  const kcalNum = Number(manualKcal.replace(',', '.'));
  const manualOk =
    manualName.trim().length >= 2 && manualKcal.trim() !== '' && Number.isFinite(kcalNum) && kcalNum >= 0 && kcalNum <= 5000;
  const addManual = () =>
    manualOk && save({ customName: manualName.trim(), kcal: Math.round(kcalNum) }, `${manualName.trim()} en el menú`);

  /** Cabecera de los pasos 2 (ración / a mano): volver a la lista y de qué comida es. */
  const stepBar = (
    <>
      <div className="rk-sheetbar">
        <button type="button" className="rk-back" onClick={backToList}>
          <Icon d={PATHS.back} size={20} stroke={2.4} />
          Elegir
        </button>
        <span className="rk-sheetbar__title">Añadir al menú</span>
        <span />
      </div>
      <p className="planmeal__ctxline">{context}</p>
    </>
  );

  let body: ReactNode;
  if (picked) {
    const unit = picked.servings.find((s) => s.id === unitId) ?? null;
    const grams = portionGrams(picked, portion);
    const kcal = planMealKcal(picked, portion);
    const per = (n: number) => formatNumber(Math.round((n * grams) / 100));
    const u = picked.isLiquid ? 'ml' : 'g';
    const inGrams = portion.servingId === null;
    const setGrams = (text: string) => {
      setGramsText(text);
      const n = Number(text.replace(',', '.'));
      setPortion({ servingId: null, quantity: Number.isFinite(n) ? Math.min(MAX_GRAMS, Math.max(0, Math.round(n))) : 0 });
    };
    body = (
      <>
        {stepBar}
        <section className="planmeal__dish" aria-label="Plato">
          <FoodIcon name={picked.name} size={72} shape="square" style={{ borderRadius: 20 }} />
          <span className="planmeal__dish-name">{picked.brand ? `${picked.name} (${picked.brand})` : picked.name}</span>
          <span className="planmeal__dish-kcal">
            <strong>{formatNumber(kcal)}</strong> kcal · {formatNumber(Math.round(grams))} {u}
          </span>
          <div className="planmeal__macros">
            <span>
              <strong>{per(picked.proteinPer100G)} g</strong>
              Proteína
            </span>
            <span>
              <strong>{per(picked.carbsPer100G)} g</strong>
              Hidratos
            </span>
            <span>
              <strong>{per(picked.fatPer100G)} g</strong>
              Grasa
            </span>
          </div>
        </section>

        <section aria-labelledby="cantidad">
          <div className="planmeal__group">
            <h2 id="cantidad">Cantidad</h2>
            {unit ? (
              <span>
                {unit.label} = {formatNumber(Math.round(unit.grams))} {u}
              </span>
            ) : null}
          </div>
          <div className="planmeal__qty">
            {unit ? (
              <div className="addfood__portions planmeal__portions" role="radiogroup" aria-label={`Ración de ${picked.name}`}>
                {QUICK_FACTORS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    role="radio"
                    aria-checked={portion.servingId === unit.id && portion.quantity === f}
                    onClick={() => {
                      dismissKeyboard();
                      setPortion({ servingId: unit.id, quantity: f });
                      setGramsText(String(Math.round(unit.grams * f)));
                    }}
                  >
                    {f === 1 ? '1' : f === 2 ? '2' : factorLabel(f)}
                  </button>
                ))}
                <button
                  type="button"
                  role="radio"
                  aria-checked={inGrams}
                  aria-label={picked.isLiquid ? 'En mililitros' : 'En gramos'}
                  onClick={() => {
                    if (!inGrams) setGrams(String(Math.round(grams)));
                    setFocusGrams(true);
                  }}
                >
                  {u}
                </button>
              </div>
            ) : null}
            {picked.servings.length > 1 ? (
              <label className="planmeal__field">
                <span>Medida</span>
                <select
                  value={unitId ?? ''}
                  onChange={(e) => {
                    const s = picked.servings.find((x) => x.id === e.target.value);
                    if (!s) return;
                    setUnitId(s.id);
                    setPortion({ servingId: s.id, quantity: 1 });
                    setGramsText(String(Math.round(s.grams)));
                  }}
                >
                  {picked.servings.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} ({formatNumber(Math.round(s.grams))} {u})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {inGrams ? (
              <label className="planmeal__field">
                <span>{picked.isLiquid ? 'Mililitros' : 'Gramos'}</span>
                <span className="addfood__kcal planmeal__grams">
                  <input
                    ref={gramsRef}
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
        </section>

        <FloatingSave
          label={`Añadir al menú · ${formatNumber(kcal)} kcal`}
          disabled={!portionGramsOk(picked, portion)}
          busy={saving}
          onClick={() => void addPicked()}
        />
      </>
    );
  } else if (manual) {
    body = (
      <>
        {stepBar}
        <section aria-labelledby="amano">
          <div className="planmeal__group">
            <h2 id="amano">A mano</h2>
          </div>
          <div className="planmeal__qty">
            <label className="planmeal__field">
              <span>Plato</span>
              <input
                className="planmeal__text"
                value={manualName}
                maxLength={200}
                placeholder="Menú del día"
                enterKeyHint="next"
                autoFocus={!manualName}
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
                  autoFocus={!!manualName}
                  onChange={(e) => setManualKcal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') dismissKeyboard();
                  }}
                />
                <span aria-hidden="true">kcal</span>
              </span>
            </label>
          </div>
          <p className="planmeal__hint">Sin macros: en el menú solo cuentan sus kcal.</p>
        </section>
        <FloatingSave
          label={manualOk ? `Añadir al menú · ${formatNumber(Math.round(kcalNum))} kcal` : 'Añadir al menú'}
          disabled={!manualOk}
          busy={saving}
          onClick={() => void addManual()}
        />
      </>
    );
  } else {
    const list = results ?? recipes ?? [];
    const mine = results ? list.filter((f) => f.source === 'USER') : list;
    const catalog = results ? list.filter((f) => f.source !== 'USER') : [];
    const row = (f: Food) => (
      <li key={f.id} className="addfood__row">
        <button type="button" className="addfood__create planmeal__pick" onClick={() => pick(f)}>
          <FoodIcon name={f.name} size={40} shape={f.source === 'USER' ? 'square' : 'circle'} />
          <span className="rk-row__main">
            <span className="rk-row__title">{f.brand ? `${f.name} (${f.brand})` : f.name}</span>
            <span className="rk-row__sub">{servingLine(f)}</span>
          </span>
          <span className="addfood__row-kcal">{formatNumber(planMealKcal(f, firstPortion(f)))} kcal</span>
          <Icon d={PATHS.forward} size={14} stroke={3} className="rk-chevron" />
        </button>
      </li>
    );
    body = (
      <>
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
              toTop();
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

        <section aria-label="Si no está">
          <h2 className="addfood__group">¿No está?</h2>
          <ul className="addfood__rows">
            <li className="addfood__row">
              <button type="button" className="addfood__create planmeal__pick" onClick={openManual}>
                <span className="addfood__row-icon">
                  <Icon d={PATHS.pencil} size={20} stroke={1.8} />
                </span>
                <span className="rk-row__main">
                  <span className="rk-row__title">{query.trim() ? `Poner «${query.trim()}» a mano` : 'Ponerlo a mano'}</span>
                  <span className="rk-row__sub">El nombre del plato y sus kcal, sin buscar</span>
                </span>
                <Icon d={PATHS.forward} size={14} stroke={3} className="rk-chevron" />
              </button>
            </li>
          </ul>
        </section>
      </>
    );
  }

  return (
    <IonPage>
      <IonContent ref={contentRef} {...dragDismiss}>
        <div className="rk-sheet plan-sheet planmeal">{body}</div>
      </IonContent>
    </IonPage>
  );
}
