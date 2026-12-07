import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { IonContent, IonModal } from '@ionic/react';
import { SWIPE_TO_CLOSE } from './swipe';
import { brioApi, type Food, type FoodSection, type HabitItem, type MealType } from '../api';
import { MEAL_ORDER, formatKcal, joinNames, mealLabel, todayIn } from '../format';
import { useBrioStore } from '../brio.store';
import { useHabitsStore } from '../habits.store';
import { logMealsOptimistic, undoMealsOptimistic } from '../optimistic';
import type { RelogItem } from '../relog';
import { tapSuccess } from '../haptics';
import { FoodIcon } from '../ui/food-icons';
import { FOOD_ICONS, type FoodIconKey } from '../ui/food-icons.data';
import { CreateFoodSheet } from './CreateFoodSheet';
import { scanFoodBarcode } from '../food/barcode';
import { QUICK_FACTORS, clampFactor, factorLabel, scaleItem, stepFactor } from '../food/portion';
import { Icon, SearchField, SheetBar } from '../ui/kit';
import { PATHS } from '../ui/paths';
import { snackbar } from '@/lib/snackbar';
import { toast } from '@/lib/toast';
import { FoodTray } from './FoodTray';
import { SandwichBuilderSheet } from '../sandwich/SandwichBuilderSheet';
import { dayChipLabel } from './day-pick';
import { useDragDismissKeyboard } from './keyboard-dismiss';
import { seasonStyle, useSeason } from '../season/season';
import { SeasonFx } from '../season/SeasonFx';
import './sheets.css';

const SEARCH_DEBOUNCE_MS = 300;
/** Platos de temporada a la vista; el resto, en su sección. */
const SEASON_PREVIEW = 4;

const MEAL_ARTICLE: Record<MealType, string> = {
  BREAKFAST: 'el desayuno',
  LUNCH: 'la comida',
  SNACK: 'la merienda',
  DINNER: 'la cena',
};
const MEAL_LOGGED: Record<MealType, string> = {
  BREAKFAST: 'Desayuno registrado',
  LUNCH: 'Comida registrada',
  SNACK: 'Merienda registrada',
  DINNER: 'Cena registrada',
};

/** Alimento elegido para añadir, con su cantidad y kcal de vista previa. */
interface Picked extends RelogItem {
  key: string;
}

function fromHabit(item: HabitItem): Picked {
  return { ...item };
}

/** Del catálogo con su ración por defecto (o 100 g). Kcal solo informativas. */
function fromFood(food: Food): Picked {
  const grams = food.servings.find((s) => s.isDefault)?.grams ?? food.servings[0]?.grams ?? 100;
  const f = grams / 100;
  return {
    key: food.id,
    foodId: food.id,
    name: food.name,
    quantityG: grams,
    kcal: food.kcalPer100 * f,
    proteinG: food.proteinPer100G * f,
    carbsG: food.carbsPer100G * f,
    fatG: food.fatPer100G * f,
  };
}

/** Clave de dibujo que manda la API; si la app no la conoce, un plato. */
function sectionIcon(icon: string): FoodIconKey {
  return icon in FOOD_ICONS ? (icon as FoodIconKey) : 'plate';
}

function portion(grams: number, isLiquid = false): string {
  return `${formatKcal(grams)} ${isLiquid ? 'ml' : 'g'}`;
}

/** La ración que se apunta de un alimento del catálogo: «1 porción», o sus gramos. */
function portionLabel(food: Food): string {
  const serving = food.servings.find((sv) => sv.isDefault) ?? food.servings[0];
  return serving ? serving.label : portion(fromFood(food).quantityG, food.isLiquid);
}

/** "Hoy", "Ayer" o el día de la semana. */
function whenLabel(day: string, today: string): string {
  if (day === today) return 'Hoy';
  const t = new Date(`${today}T12:00:00Z`);
  const d = new Date(`${day}T12:00:00Z`);
  const diff = Math.round((t.getTime() - d.getTime()) / 86_400_000);
  if (diff === 1) return 'Ayer';
  const weekday = new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' }).format(d);
  return weekday.charAt(0).toUpperCase() + weekday.slice(1);
}

/** Cierra el teclado. */
function dismissKeyboard() {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement) el.blur();
}

interface AddFoodSheetProps {
  isOpen: boolean;
  initialMealType: MealType;
  onClose: () => void;
}

/**
 * Añadir comida (lienzo «Brío · Añadir comida y tostada»). Arriba, en grande,
 * a qué comida y a qué día se apunta y cuánto te queda; debajo, lo de siempre,
 * tus frecuentes y lo típico por tipo, todo a un toque. Al buscar, la cabecera
 * se pliega y el buscador sube con «Cancelar» para que los resultados quepan
 * sobre el teclado. La barra de abajo suma lo elegido y, con el teclado
 * abierto, se pega a él como una franja (`body.kb-open`).
 */
export function AddFoodSheet({ isOpen, initialMealType, onClose }: AddFoodSheetProps) {
  const day = useBrioStore((s) => s.day);
  const timezone = useBrioStore((s) => s.profile?.timezone ?? 'Europe/Madrid');
  const summary = useBrioStore((s) => s.summary);
  const habitsByMeal = useHabitsStore((s) => s.byMeal);
  const loadHabits = useHabitsStore((s) => s.load);
  const invalidateHabits = useHabitsStore((s) => s.invalidate);

  const [mealType, setMealType] = useState<MealType>(initialMealType);
  const [picked, setPicked] = useState<Record<string, Picked>>({});
  /** Multiplicador de ración de cada alimento elegido (×1 si no se ha tocado). */
  const [factors, setFactors] = useState<Record<string, number>>({});
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Food[] | null>(null);
  /** El buscador tiene el foco: la cabecera se pliega. */
  const [focused, setFocused] = useState(false);
  const [quickKcal, setQuickKcal] = useState('');
  /** Escribiendo las kcal a mano: el teclado numérico no tiene intro y se confirma en la barra. */
  const [quickFocused, setQuickFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [scanning, setScanning] = useState(false);
  /** Código escaneado que no conocíamos: se pasa al crear el alimento. */
  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);
  /** Lo típico por `momento|día`: el día decide la temporada (Navidad, verano…). */
  const [typical, setTypical] = useState<Record<string, FoodSection[]>>({});
  const [section, setSection] = useState<string | null>(null);
  /** Bandeja abierta: la lista de lo que vas a añadir, para revisarla (TASK-432). */
  const [trayOpen, setTrayOpen] = useState(false);
  /** Creador de bocatas y tostadas abierto (TASK-433). */
  const [building, setBuilding] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const contentRef = useRef<HTMLIonContentElement | null>(null);
  const dragDismiss = useDragDismissKeyboard();
  const realToday = todayIn(timezone);
  /** Día en que se apunta: el que estás viendo, o el que elijas. */
  const [on, setOn] = useState(day);

  useEffect(() => {
    if (!isOpen) return;
    setMealType(initialMealType);
    setPicked({});
    setFactors({});
    setQuery('');
    setResults(null);
    setFocused(false);
    setQuickKcal('');
    setSection(null);
    setTrayOpen(false);
  }, [isOpen, initialMealType]);

  useEffect(() => {
    if (isOpen) setOn(day > realToday ? realToday : day);
  }, [isOpen, day, realToday]);

  useEffect(() => setSection(null), [mealType]);

  useEffect(() => {
    if (isOpen) void loadHabits(mealType);
  }, [isOpen, mealType, loadHabits]);

  // Lo típico de cada momento del día y su temporada: se pide una vez por momento y día.
  const typicalKey = `${mealType}|${on}`;
  useEffect(() => {
    if (!isOpen || typical[typicalKey]) return;
    brioApi
      .typicalFoods(mealType, on)
      .then((foods) => setTypical((t) => ({ ...t, [typicalKey]: foods })))
      .catch(() => undefined);
  }, [isOpen, mealType, on, typicalKey, typical]);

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

  const habits = habitsByMeal[mealType];
  const items = Object.values(picked).map((i) => scaleItem(i, factors[i.key] ?? 1));
  const total = items.reduce((s, i) => s + i.kcal, 0);
  // Sin nada elegido no hay bandeja que enseñar.
  useEffect(() => {
    if (items.length === 0) setTrayOpen(false);
  }, [items.length]);
  const setFactor = (key: string, f: number) => setFactors((x) => ({ ...x, [key]: clampFactor(f) }));
  // Lo que queda solo se sabe del día que está cargado.
  const remaining = on === day ? (summary?.totals.kcalRemaining ?? null) : null;
  /** Kcal de una fila: con su ración multiplicada si ya está elegida. */
  const kcalOf = (it: Picked) => (picked[it.key] ? scaleItem(it, factors[it.key] ?? 1).kcal : it.kcal);
  /** − ×1 + bajo un frecuente elegido y en la bandeja. */
  const stepperFor = (it: { key: string; name: string }) => (
    <PortionStepper name={it.name} factor={factors[it.key] ?? 1} onChange={(f) => setFactor(it.key, f)} />
  );

  const toggle = (item: Picked) =>
    setPicked((p) => {
      const next = { ...p };
      if (next[item.key]) delete next[item.key];
      else next[item.key] = item;
      return next;
    });

  const toggleCombo = (combo: HabitItem[]) =>
    setPicked((p) => {
      const next = { ...p };
      const all = combo.every((i) => next[i.key]);
      for (const i of combo) {
        if (all) delete next[i.key];
        else next[i.key] = fromHabit(i);
      }
      return next;
    });

  const quickKcalNum = Number(quickKcal.replace(',', '.'));
  const canQuick = query.trim().length > 1 && Number.isFinite(quickKcalNum) && quickKcalNum > 0;

  function addQuick() {
    if (!canQuick) return;
    const name = query.trim();
    toggle({
      key: `text:${name.toLowerCase()}`,
      foodId: null,
      name,
      quantityG: 1,
      kcal: quickKcalNum,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
    });
    setQuery('');
    setQuickKcal('');
    dismissKeyboard();
  }

  /** «Cancelar» del buscador: fuera texto y teclado, vuelve la cabecera. */
  function cancelSearch() {
    setQuery('');
    setQuickKcal('');
    setFocused(false);
    searchRef.current?.blur();
  }

  /** Escanea un envase: si lo conocemos (o está en Open Food Facts) se añade; si no, a crearlo. */
  async function scan() {
    const code = await scanFoodBarcode();
    if (!code) return;
    setScanning(true);
    try {
      const food = await brioApi.foodByBarcode(code);
      if (food) {
        const item = fromFood(food);
        setResults([food]);
        setPicked((p) => ({ ...p, [item.key]: item }));
        void tapSuccess();
        toast.success(`${food.name} añadido`, 'Ajusta la cantidad si no es la ración entera.');
      } else {
        setUnknownBarcode(code);
        setCreating(true);
        toast.info('No conocemos ese producto', 'Apunta lo que pone la etiqueta y quedará guardado para la próxima.');
      }
    } catch {
      toast.error('No se pudo buscar el código');
    } finally {
      setScanning(false);
    }
  }

  /** Apunta lo elegido (y, si vienen, estos alimentos de más: la tostada recién configurada). */
  async function save(extra: typeof items = []) {
    const toLog = [...items, ...extra];
    if (toLog.length === 0) return;
    setSaving(true);
    try {
      // La hoja se cierra y la comida sale en el día al instante; la petición va detrás.
      onClose();
      void tapSuccess();
      const created = await logMealsOptimistic(toLog, mealType, on);
      invalidateHabits();
      const kcal = created.reduce((s, e) => s + e.kcal, 0);
      snackbar.undo(
        `${MEAL_LOGGED[mealType]}${on === realToday ? '' : ` · ${dayChipLabel(on, realToday).toLowerCase()}`} · ${formatKcal(kcal)} kcal`, async () => {
        await undoMealsOptimistic(created.map((c) => c.id), on);
        invalidateHabits();
      }, { tone: 'food', icon: 'food', undone: 'Comida quitada' });
    } catch {
      toast.error('No se pudo añadir');
    } finally {
      setSaving(false);
    }
  }

  const searchMode = focused || query.trim().length > 0;
  const dayLabel = dayChipLabel(on, realToday);

  const countLabel = items.length ? `${formatKcal(total)} kcal` : 'Elige lo que has tomado';
  // Con algo elegido, sus dibujos ya dicen cuántos son: abajo, lo que quedará.
  const subLabel = items.length
    ? remaining !== null
      ? `Quedarán ${formatKcal(remaining - total)} kcal`
      : items.length === 1
        ? '1 alimento'
        : `${items.length} alimentos`
    : remaining !== null
      ? `Te quedan ${formatKcal(remaining)} kcal${on === realToday ? ' hoy' : ''}`
      : '';

  const combos = useMemo(() => habits?.combos ?? [], [habits]);
  // Mientras llega el de otro día, se sigue enseñando lo del momento que ya había.
  const sections =
    typical[typicalKey] ?? Object.entries(typical).find(([k]) => k.startsWith(`${mealType}|`))?.[1] ?? [];
  const openSection = sections.find((sec) => sec.code === section) ?? null;
  // Lo de aquí arriba; las cocinas del mundo, en su propio bloque (TASK-431).
  const homeSections = sections.filter((sec) => !sec.group);
  const worldSections = sections.filter((sec) => sec.group === 'world');
  // Lo de temporada (Navidad, Semana Santa, verano…), lo primero.
  const seasonSection = sections.find((sec) => sec.group === 'season') ?? null;
  const season = useSeason(on);
  const sectionButton = (sec: FoodSection) => {
    const count = sec.foods.filter((f) => picked[f.id]).length;
    return (
      <button
        key={sec.code}
        type="button"
        className="addfood__sec"
        aria-label={`${sec.label}${count ? `, ${count} elegidos` : ''}`}
        onClick={() => setSection(sec.code)}
      >
        <span className="addfood__freq-bubble">
          <FoodIcon icon={sectionIcon(sec.icon)} size={52} />
          {count ? <span className="addfood__sec-count">{count}</span> : null}
        </span>
        <span className="addfood__sec-label">{sec.label}</span>
      </button>
    );
  };

  /** Fila de un alimento del catálogo: al elegirlo se abre con sus raciones. */
  const foodRow = (food: Food, sub: string) => {
    const item = fromFood(food);
    const isOn = !!picked[item.key];
    const scaled = scaleItem(item, factors[item.key] ?? 1);
    return (
      <FoodRow
        key={food.id}
        icon={<FoodIcon name={food.name} size={40} shape={food.source === 'USER' ? 'square' : 'circle'} />}
        name={food.name}
        sub={isOn ? `${portion(scaled.quantityG, food.isLiquid)} · ${formatKcal(scaled.kcal)} kcal` : sub}
        kcal={isOn ? null : `${formatKcal(item.kcal)} kcal`}
        on={isOn}
        onToggle={() => toggle(item)}
        portion={
          isOn ? (
            <PortionPicker name={food.name} factor={factors[item.key] ?? 1} onChange={(f) => setFactor(item.key, f)} />
          ) : null
        }
      />
    );
  };

  const mine = results?.filter((f) => f.source === 'USER') ?? [];
  const catalog = results?.filter((f) => f.source !== 'USER') ?? [];

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} className="rk-modal-full" {...SWIPE_TO_CLOSE}>
      <IonContent ref={contentRef} {...dragDismiss}>
        <div className={`rk-sheet addfood${searchMode ? ' is-searching' : ''}`}>
          <span className="rk-grab" aria-hidden="true" />

          {searchMode ? null : (
            <>
              <SheetBar title="Añadir comida" onCancel={onClose} />
              <header className="addfood__ctx">
                <label className="addfood__meal">
                  <span className="addfood__meal-name">{mealLabel(mealType)}</span>
                  <Icon d={PATHS.down} size={20} stroke={2.6} />
                  {/* El selector del sistema, invisible encima del título: el toque abre la rueda. */}
                  <select
                    aria-label="Comida del día"
                    value={mealType}
                    onChange={(e) => setMealType(e.target.value as MealType)}
                  >
                    {MEAL_ORDER.map((t) => (
                      <option key={t} value={t}>
                        {mealLabel(t)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="addfood__ctx-row">
                  <label className="addfood__day">
                    <Icon d={PATHS.calendar} size={16} stroke={2} />
                    {dayLabel}
                    <input
                      type="date"
                      aria-label="Día de la comida"
                      max={realToday}
                      value={on}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v && v <= realToday) setOn(v);
                      }}
                    />
                  </label>
                  {remaining !== null ? (
                    <span className="addfood__left">
                      Te quedan <strong>{formatKcal(remaining)} kcal</strong>
                    </span>
                  ) : null}
                </div>
              </header>
            </>
          )}

          <div className="rk-search-row addfood__search">
            <SearchField
              label="Buscar alimento"
              placeholder="Busca lo que has tomado"
              value={query}
              onChange={setQuery}
              inputRef={searchRef}
              onFocus={() => {
                setFocused(true);
                // La cabecera se pliega: el buscador, arriba del todo.
                void contentRef.current?.scrollToTop(0);
              }}
              onBlur={() => setFocused(false)}
            />
            {searchMode ? (
              <button
                type="button"
                className="rk-textbtn"
                // Sin soltar el foco antes del toque: si no, la cabecera vuelve y el botón se mueve.
                onMouseDown={(e) => e.preventDefault()}
                onClick={cancelSearch}
              >
                Cancelar
              </button>
            ) : (
              <button
                type="button"
                className="addfood__scan"
                aria-label="Escanear código de barras"
                disabled={scanning}
                onClick={() => void scan()}
              >
                <Icon d={PATHS.barcode} size={22} />
              </button>
            )}
          </div>

          {searchMode ? (
            <>
              <p className="addfood__ctxline">
                Añadiendo a <strong>{mealLabel(mealType)}</strong> · {dayLabel}
              </p>

              {results === null ? (
                habits && habits.recent.length > 0 ? (
                  <section aria-label="Recientes">
                    <h2 className="addfood__group">Recientes</h2>
                    <ul className="addfood__rows">
                      {habits.recent.map((r) => (
                        <FoodRow
                          key={r.key}
                          icon={<FoodIcon name={r.name} size={40} />}
                          name={r.name}
                          sub={`${whenLabel(r.lastOn, day)} · ${portion(r.quantityG)} · ${formatKcal(kcalOf(r))} kcal`}
                          kcal={null}
                          on={!!picked[r.key]}
                          onToggle={() => toggle(fromHabit(r))}
                        />
                      ))}
                    </ul>
                  </section>
                ) : null
              ) : (
                <>
                  {mine.length > 0 ? (
                    <section aria-label="Tus recetas y alimentos">
                      <h2 className="addfood__group">Tuyos</h2>
                      <ul className="addfood__rows">
                        {mine.map((f) => foodRow(f, `${f.brand ? `${f.brand} · ` : ''}${portion(fromFood(f).quantityG, f.isLiquid)}`))}
                      </ul>
                    </section>
                  ) : null}
                  {catalog.length > 0 ? (
                    <section aria-label="Alimentos">
                      <h2 className="addfood__group">Alimentos</h2>
                      <ul className="addfood__rows">
                        {catalog.map((f) => {
                          const serving = f.servings.find((s) => s.isDefault) ?? f.servings[0];
                          const amount = portion(fromFood(f).quantityG, f.isLiquid);
                          return foodRow(f, `${f.brand ? `${f.brand} · ` : ''}${serving ? `${serving.label} · ${amount}` : amount}`);
                        })}
                      </ul>
                    </section>
                  ) : null}

                  <section aria-label="Si no está">
                    <h2 className="addfood__group">¿No está?</h2>
                    <ul className="addfood__rows">
                      <li className={`addfood__row${quickFocused ? ' is-active' : ''}`}>
                        <span className="addfood__row-icon">
                          <Icon d={PATHS.pencil} size={20} stroke={1.8} />
                        </span>
                        <span className="rk-row__main">
                          <span className="rk-row__title">Apuntar a mano</span>
                          <span className="rk-row__sub">«{query.trim()}», solo sus kcal</span>
                        </span>
                        <label className="addfood__kcal">
                          <span className="rk-visually-hidden">Kilocalorías de {query.trim()}</span>
                          <input
                            inputMode="numeric"
                            enterKeyHint="done"
                            placeholder="0"
                            value={quickKcal}
                            onFocus={() => setQuickFocused(true)}
                            onBlur={() => setQuickFocused(false)}
                            onChange={(e) => setQuickKcal(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') addQuick();
                            }}
                          />
                          <span aria-hidden="true">kcal</span>
                        </label>
                      </li>
                      <li className="addfood__row">
                        <button type="button" className="addfood__create" onClick={() => setCreating(true)}>
                          <span className="addfood__row-icon addfood__row-icon--tint">
                            <Icon d={PATHS.plus} size={20} stroke={2.4} />
                          </span>
                          <span className="rk-row__main">
                            <span className="rk-row__title">Crear «{query.trim()}» como alimento</span>
                            <span className="rk-row__sub">Con los valores de la etiqueta, para siempre</span>
                          </span>
                          <Icon d={PATHS.forward} size={14} stroke={3} className="rk-chevron" />
                        </button>
                      </li>
                    </ul>
                  </section>
                </>
              )}
            </>
          ) : openSection ? (
            <section aria-labelledby="seccion">
              <div className="addfood__sec-head">
                <button type="button" className="rk-textbtn addfood__sec-back" onClick={() => setSection(null)}>
                  <Icon d={PATHS.back} size={16} stroke={2.4} />
                  Todo
                </button>
                <FoodIcon icon={sectionIcon(openSection.icon)} size={30} />
                <span id="seccion" className="addfood__sec-title">
                  {openSection.label}
                </span>
              </div>
              <ul className="addfood__rows">
                {openSection.foods.map((food) => foodRow(food, portionLabel(food)))}
              </ul>
            </section>
          ) : (
            <>
              <button type="button" className="addfood__builder" onClick={() => setBuilding(true)}>
                <span className="addfood__builder-icon">
                  <FoodIcon icon="toast" size={52} shape="square" />
                </span>
                <span className="rk-row__main">
                  <span className="rk-row__title">Monta tu tostada o bocata</span>
                  <span className="rk-row__sub">Elige la base y lo que lleva</span>
                </span>
                <Icon d={PATHS.forward} size={14} stroke={3} className="rk-chevron" />
              </button>

              {seasonSection ? (
                <section
                  aria-labelledby="temporada"
                  className="addfood__season"
                  style={season ? seasonStyle(season) : undefined}
                >
                  {season ? <SeasonFx code={season.code} /> : null}
                  <div className="addfood__head">
                    <h2 id="temporada">De temporada</h2>
                    <span>{seasonSection.label}</span>
                  </div>
                  <ul className="addfood__rows">
                    {seasonSection.foods.slice(0, SEASON_PREVIEW).map((food) => foodRow(food, portionLabel(food)))}
                  </ul>
                  {seasonSection.foods.length > SEASON_PREVIEW ? (
                    <button type="button" className="rk-textbtn addfood__season-more" onClick={() => setSection(seasonSection.code)}>
                      Ver los {seasonSection.foods.length} de {seasonSection.label}
                    </button>
                  ) : null}
                </section>
              ) : null}

              {combos.length > 0 ? (
                <section aria-labelledby="siempre">
                  <div className="addfood__head">
                    <h2 id="siempre">Lo de siempre</h2>
                    <span>en {MEAL_ARTICLE[mealType]}</span>
                  </div>
                  <div className="addfood__combos">
                    {combos.map((combo) => {
                      const added = combo.items.every((i) => picked[i.key]);
                      const name = joinNames(combo.items.map((i) => i.name));
                      return (
                        <div key={combo.items.map((i) => i.key).join('|')} className="addfood__combo">
                          <div className="addfood__combo-icons">
                            {combo.items.slice(0, 3).map((i, idx) => (
                              <FoodIcon
                                key={i.key}
                                name={i.name}
                                size={40}
                                style={{ border: '2px solid #FFFFFF', marginLeft: idx ? -10 : 0 }}
                              />
                            ))}
                          </div>
                          <span className="addfood__combo-name">{name}</span>
                          <span className="addfood__combo-meta">
                            {combo.count} veces · {formatKcal(combo.kcal)} kcal
                          </span>
                          <button
                            type="button"
                            className={`addfood__combo-add${added ? ' is-on' : ''}`}
                            aria-label={`${added ? 'Quitar' : 'Añadir'} ${name}`}
                            onClick={() => toggleCombo(combo.items)}
                          >
                            <Icon d={added ? PATHS.check : PATHS.plus} size={18} stroke={2.6} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {habits && habits.frequent.length > 0 ? (
                <section aria-labelledby="frec">
                  <div className="addfood__head">
                    <h2 id="frec">Tus frecuentes</h2>
                  </div>
                  <div className="addfood__freq">
                    {habits.frequent.map((f) => {
                      const isOn = !!picked[f.key];
                      return (
                        <div key={f.key} className="addfood__freq-cell">
                          <button
                            type="button"
                            className="addfood__freq-item"
                            aria-pressed={isOn}
                            aria-label={`${f.name}, ${portion(f.quantityG)}, ${formatKcal(f.kcal)} kcal`}
                            onClick={() => toggle(fromHabit(f))}
                          >
                            <span className="addfood__freq-bubble">
                              <FoodIcon
                                name={f.name}
                                size={56}
                                style={isOn ? { boxShadow: '0 0 0 2.5px var(--brio-tint)' } : undefined}
                              />
                              {isOn ? (
                                <span className="addfood__freq-check" aria-hidden="true">
                                  <Icon d={PATHS.check} size={12} stroke={3} />
                                </span>
                              ) : null}
                            </span>
                            <span className="addfood__freq-name">{f.name.split(' ')[0]}</span>
                            {isOn ? null : (
                              <span className="addfood__freq-kcal">{formatKcal(kcalOf(fromHabit(f)))} kcal</span>
                            )}
                          </button>
                          {isOn ? stepperFor(f) : null}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {homeSections.length > 0 ? (
                <section aria-labelledby="secciones">
                  <div className="addfood__head">
                    <h2 id="secciones">Por tipo</h2>
                  </div>
                  <div className="addfood__secs">{homeSections.map(sectionButton)}</div>
                </section>
              ) : null}

              {worldSections.length > 0 ? (
                <section aria-labelledby="mundo">
                  <div className="addfood__head">
                    <h2 id="mundo">Cocinas del mundo</h2>
                  </div>
                  <div className="addfood__secs">{worldSections.map(sectionButton)}</div>
                </section>
              ) : null}

              {habits && habits.recent.length > 0 ? (
                <section aria-labelledby="rec">
                  <div className="addfood__head">
                    <h2 id="rec">Recientes</h2>
                  </div>
                  <ul className="addfood__rows">
                    {habits.recent.map((r) => (
                      <FoodRow
                        key={r.key}
                        icon={<FoodIcon name={r.name} size={40} />}
                        name={r.name}
                        sub={`${whenLabel(r.lastOn, day)} · ${portion(r.quantityG)}`}
                        kcal={`${formatKcal(kcalOf(r))} kcal`}
                        on={!!picked[r.key]}
                        onToggle={() => toggle(fromHabit(r))}
                      />
                    ))}
                  </ul>
                </section>
              ) : null}

              {habits && habits.frequent.length === 0 ? (
                <p className="rk-note">
                  Lo que apuntes para {MEAL_ARTICLE[mealType]} irá apareciendo aquí, en tus frecuentes.
                </p>
              ) : null}
            </>
          )}
        </div>
      </IonContent>

      {trayOpen ? (
        <>
          <div className="addfood__tray-scrim" onClick={() => setTrayOpen(false)} />
          <FoodTray
            title={`Vas a añadir a ${MEAL_ARTICLE[mealType]}`}
            items={items}
            portionFor={stepperFor}
            onRemove={(key) => toggle(picked[key])}
            onClear={() => {
              setPicked({});
              setFactors({});
            }}
          />
        </>
      ) : null}

      <div className="addfood__bar">
        {quickFocused ? (
          <>
            <span className="rk-row__main">
              <span className="addfood__bar-count">
                {query.trim()}
                {canQuick ? ` · ${formatKcal(quickKcalNum)} kcal` : ''}
              </span>
              <span className="rk-row__sub">Sin macros: solo cuentan las kcal</span>
            </span>
            <button
              type="button"
              className="rk-btn"
              disabled={!canQuick}
              onMouseDown={(e) => e.preventDefault()}
              onClick={addQuick}
            >
              Apuntar
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="addfood__bar-summary"
              aria-expanded={trayOpen}
              aria-label={items.length ? `${items.length === 1 ? '1 alimento' : `${items.length} alimentos`}, ${countLabel}. ${trayOpen ? 'Ocultar' : 'Ver'} la lista` : countLabel}
              disabled={items.length === 0}
              onClick={() => setTrayOpen((v) => !v)}
            >
              {items.length ? (
                <span className="addfood__bar-icons" aria-hidden="true">
                  {items.slice(0, 2).map((it, idx) => (
                    <FoodIcon key={it.key} name={it.name} size={30} style={{ marginLeft: idx ? -10 : 0, border: '2px solid #FFFFFF' }} />
                  ))}
                </span>
              ) : null}
              <span className="rk-row__main">
                <span className="addfood__bar-count">{countLabel}</span>
                {subLabel ? <span className="rk-row__sub addfood__bar-sub">{subLabel}</span> : null}
              </span>
              {items.length ? (
                <span className={`addfood__bar-chevron${trayOpen ? ' is-open' : ''}`} aria-hidden="true">
                  <Icon d={PATHS.up} size={16} stroke={2.4} />
                </span>
              ) : null}
            </button>
            <button type="button" className="rk-btn" disabled={saving || items.length === 0} onClick={() => void save()}>
              Añadir
            </button>
          </>
        )}
      </div>
      <SandwichBuilderSheet
        isOpen={building}
        mealLabel={MEAL_ARTICLE[mealType]}
        onClose={() => setBuilding(false)}
        onAdd={(r) => {
          setBuilding(false);
          const add = 'food' in r ? [fromFood(r.food)] : r.items;
          const keyed = add.map((i) => (i.key === 'base' ? { ...i, key: `pan:${i.foodId}` } : i));
          // «Añadir al desayuno» apunta la tostada al momento (con lo que ya hubiera en la bandeja):
          // antes solo la dejaba en la bandeja y había que volver a pulsar «Añadir».
          void save(keyed.map((i) => scaleItem(i, 1)));
        }}
      />
      <CreateFoodSheet
        isOpen={creating}
        initialName={query.trim()}
        barcode={unknownBarcode}
        onClose={() => {
          setCreating(false);
          setUnknownBarcode(null);
        }}
        onCreated={(food) => {
          setCreating(false);
          setUnknownBarcode(null);
          setResults((r) => [food, ...(r ?? [])]);
          const item = fromFood(food);
          setPicked((p) => ({ ...p, [item.key]: item }));
        }}
      />
    </IonModal>
  );
}

/**
 * Fila de alimento: dibujo, nombre, ración y el ⊕ / ✓. Elegida, se tiñe y
 * enseña debajo cómo ajustar la ración.
 */
function FoodRow({
  icon,
  name,
  sub,
  kcal,
  on,
  onToggle,
  portion,
}: {
  icon: ReactNode;
  name: string;
  sub: string;
  kcal: string | null;
  on: boolean;
  onToggle: () => void;
  portion?: ReactNode;
}) {
  return (
    <li className={`addfood__row${on ? ' is-on' : ''}`}>
      <div className="addfood__row-line">
        {icon}
        <span className="rk-row__main">
          <span className="rk-row__title">{name}</span>
          <span className="rk-row__sub">{sub}</span>
        </span>
        {kcal ? <span className="addfood__row-kcal">{kcal}</span> : null}
        <AddToggle on={on} name={name} onClick={onToggle} />
      </div>
      {portion}
    </li>
  );
}

function AddToggle({ on, name, onClick }: { on: boolean; name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="rk-iconbtn addfood__toggle"
      aria-pressed={on}
      aria-label={`${on ? 'Quitar' : 'Añadir'} ${name}`}
      // El toque no cierra el teclado: se puede seguir buscando.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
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
  );
}

/** Raciones típicas de un alimento elegido: ½ · 1 · 1½ · 2. Un valor afinado a mano no marca ninguna. */
function PortionPicker({ name, factor, onChange }: { name: string; factor: number; onChange: (f: number) => void }) {
  return (
    <div className="addfood__portions" role="radiogroup" aria-label={`Ración de ${name}`}>
      {QUICK_FACTORS.map((f) => (
        <button
          key={f}
          type="button"
          role="radio"
          aria-checked={factor === f}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(f)}
        >
          {f === 1 ? '1' : f === 2 ? '2' : factorLabel(f)}
        </button>
      ))}
    </div>
  );
}

/** − ×1 + bajo un frecuente elegido y en la bandeja: pasos de 0,1. */
function PortionStepper({ name, factor, onChange }: { name: string; factor: number; onChange: (f: number) => void }) {
  return (
    <span className="addfood__portion" role="group" aria-label={`Ración de ${name}`}>
      <button type="button" aria-label="Un poco menos" onClick={() => onChange(stepFactor(factor, -1))}>
        −
      </button>
      <span className="addfood__portion-value" aria-live="polite">
        {factor === 1 ? '×1' : factorLabel(factor)}
      </span>
      <button type="button" aria-label="Un poco más" onClick={() => onChange(stepFactor(factor, 1))}>
        +
      </button>
    </span>
  );
}
