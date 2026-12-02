import { useEffect, useRef, useState } from 'react';
import { IonContent, IonModal } from '@ionic/react';
import { toast } from '@/lib/toast';
import { brioApi, isApiError, type Food, type SandwichBase, type SandwichBuilder } from '../api';
import type { TrayItem } from '../sheets/FoodTray';
import { trayTotals } from '../sheets/food-tray';
import { SWIPE_TO_CLOSE } from '../sheets/swipe';
import { useDragDismissKeyboard } from '../sheets/keyboard-dismiss';
import { formatKcal } from '../format';
import { FoodIcon } from '../ui/food-icons';
import type { FoodIconKey } from '../ui/food-icons.data';
import { Icon, SearchField, SheetBar, Switch } from '../ui/kit';
import { PATHS } from '../ui/paths';
import { defaultGramsOf, sandwichItems, sandwichName, toggleLine, type SandwichLine } from './sandwich';
import '../sheets/sheets.css';
import './sandwich.css';

let cache: SandwichBuilder | null = null;

/** Lo que vuelve a «Añadir alimento»: la receta guardada o los ingredientes sueltos. */
export type SandwichResult = { food: Food } | { items: TrayItem[] };

type Kind = SandwichBase['kind'];

const MIN_G = 5;
const MAX_G = 400;
const SEARCH_DEBOUNCE_MS = 250;

/** Las bases, en el orden en que se enseñan, con su nombre y su dibujo. */
const KINDS: { kind: Kind; label: string; icon: FoodIconKey }[] = [
  { kind: 'tostada', label: 'Tostada', icon: 'toast' },
  { kind: 'bocata', label: 'Bocata', icon: 'sandwich' },
  { kind: 'sandwich', label: 'Sándwich', icon: 'bread' },
  { kind: 'wrap', label: 'Wrap', icon: 'kebab' },
  { kind: 'burrito', label: 'Burrito', icon: 'burrito' },
];
const kindInfo = (kind: Kind) => KINDS.find((k) => k.kind === kind) ?? KINDS[0];

/** «el desayuno» → «al desayuno»; «la cena» → «a la cena». */
const toMeal = (meal: string) => (meal.startsWith('el ') ? `al ${meal.slice(3)}` : `a ${meal}`);

/** Cierra el teclado. */
function dismissKeyboard() {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.blur();
}

/**
 * Configura tu tostada (lienzo «Brío · Añadir comida y tostada», TASK-433):
 * arriba, cómo va quedando con sus kcal y macros; la base se elige con
 * dibujos y el pan con chips; lo que lleva son fichas con su dibujo y sus
 * gramos, o cualquier alimento con el buscador. «Revisar» lleva al segundo
 * paso: cantidades, nombre y si se guarda en tus recetas (por defecto sí: así
 * cuenta como un solo alimento y la próxima vez sale al buscarlo).
 */
export function SandwichBuilderSheet({
  isOpen,
  mealLabel,
  onClose,
  onAdd,
}: {
  isOpen: boolean;
  /** «el desayuno», «la comida»…: para el botón final. */
  mealLabel: string;
  onClose: () => void;
  onAdd: (result: SandwichResult) => void;
}) {
  const [data, setData] = useState<SandwichBuilder | null>(cache);
  const [step, setStep] = useState<'build' | 'review'>('build');
  const [base, setBase] = useState<SandwichBase | null>(null);
  const [baseGrams, setBaseGrams] = useState(0);
  const [lines, setLines] = useState<SandwichLine[]>([]);
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [save, setSave] = useState(true);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Food[] | null>(null);
  const [focused, setFocused] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const contentRef = useRef<HTMLIonContentElement | null>(null);
  const dragDismiss = useDragDismissKeyboard();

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
    if (!isOpen) return;
    setStep('build');
    setBase(null);
    setLines([]);
    setQuery('');
    setFocused(false);
    setName('');
    setNameTouched(false);
    setSave(true);
    if (cache) return;
    brioApi
      .sandwichBuilder()
      .then((d) => {
        cache = d;
        setData(d);
      })
      .catch(() => toast.error('No se pudieron cargar los ingredientes'));
  }, [isOpen]);

  const pickBase = (b: SandwichBase) => {
    setBase(b);
    setBaseGrams(b.grams);
  };

  // Se abre ya con una tostada puesta: la vista previa nunca sale vacía.
  useEffect(() => {
    if (!isOpen || base || !data?.bases.length) return;
    pickBase(data.bases.find((b) => b.kind === 'tostada') ?? data.bases[0]);
  }, [isOpen, base, data]);

  const sizedBase = base ? { ...base, grams: baseGrams } : null;
  const autoName = sandwichName(sizedBase, lines);
  useEffect(() => {
    if (!nameTouched) setName(autoName);
  }, [autoName, nameTouched]);
  const items = sandwichItems(sizedBase, lines);
  const totals = trayTotals(items);
  const grams = items.reduce((s, i) => s + i.quantityG, 0);

  const kinds = KINDS.filter((k) => data?.bases.some((b) => b.kind === k.kind));
  const kind = base?.kind ?? 'tostada';
  const breads = data?.bases.filter((b) => b.kind === kind) ?? [];
  const what = kindInfo(kind).label.toLowerCase();

  const toggle = (food: Food) => setLines((ls) => toggleLine(ls, food));
  /** Desde el buscador: se añade (o se quita), se limpia y el teclado sigue abierto para el siguiente. */
  const pickResult = (food: Food) => {
    toggle(food);
    setQuery('');
    searchRef.current?.focus();
  };
  const stepGrams = (key: string, dir: 1 | -1) => {
    if (key === 'base' && base) {
      setBaseGrams((g) => Math.min(MAX_G, Math.max(MIN_G, g + dir * Math.max(5, Math.round(base.grams / 4)))));
      return;
    }
    setLines((ls) =>
      ls.map((l) => {
        if (l.food.id !== key) return l;
        const unit = Math.max(5, Math.round(defaultGramsOf(l.food) / 2));
        return { ...l, grams: Math.min(MAX_G, Math.max(MIN_G, l.grams + dir * unit)) };
      }),
    );
  };
  const remove = (key: string) => setLines((ls) => ls.filter((l) => l.food.id !== key));

  async function add() {
    if (!base) return;
    if (!save) {
      onAdd({ items });
      return;
    }
    setBusy(true);
    try {
      const food = await brioApi.createRecipe({
        name: name.trim() || autoName,
        servings: 1,
        ingredients: items.map((i) => ({ foodId: i.foodId as string, grams: i.quantityG })),
      });
      toast.success('Guardado en tus recetas', 'La próxima vez búscalo por su nombre.');
      onAdd({ food });
    } catch (e) {
      toast.error('No se pudo guardar', isApiError(e) ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  const chosen = new Map(lines.map((l) => [l.food.id, l.grams]));
  const searchMode = focused || query.trim().length > 0;
  const preview = (size: number) => <Preview base={base} lines={lines} size={size} kind={kind} />;

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} className="rk-modal-full" {...SWIPE_TO_CLOSE}>
      <IonContent ref={contentRef} {...dragDismiss}>
        {step === 'build' ? (
          <div className={`rk-sheet sandwich${searchMode ? ' is-searching' : ''}`}>
            <span className="rk-grab" aria-hidden="true" />

            {searchMode ? (
              <div className="sandwich__mini">
                {preview(36)}
                <span className="sandwich__mini-name">{autoName || `Tu ${what}`}</span>
                <span className="sandwich__mini-kcal">{formatKcal(totals.kcal)} kcal</span>
              </div>
            ) : (
              <>
                <SheetBar title={`Configura tu ${what}`} cancelLabel="Atrás" onCancel={onClose} />

                <div className="sandwich__hero">
                  {preview(112)}
                  <div className="sandwich__hero-text">
                    <span className="sandwich__hero-name">{autoName || `Tu ${what}`}</span>
                    <span className="sandwich__hero-kcal">
                      <strong>{formatKcal(totals.kcal)}</strong> kcal
                    </span>
                    <Macros protein={totals.protein} carbs={totals.carbs} fat={totals.fat} />
                  </div>
                </div>

                <section aria-labelledby="base">
                  <div className="addfood__head">
                    <h2 id="base">La base</h2>
                  </div>
                  <div className="sandwich__kinds" role="radiogroup" aria-label="Tipo de base">
                    {kinds.map((k) => (
                      <button
                        key={k.kind}
                        type="button"
                        role="radio"
                        aria-checked={kind === k.kind}
                        className="sandwich__kind"
                        onClick={() => {
                          const first = data?.bases.find((b) => b.kind === k.kind);
                          if (first && kind !== k.kind) pickBase(first);
                        }}
                      >
                        <FoodIcon icon={k.icon} size={44} />
                        <span>{k.label}</span>
                      </button>
                    ))}
                  </div>
                  {breads.length > 1 ? (
                    <div className="sandwich__breads" role="radiogroup" aria-label="Pan">
                      {breads.map((b) => (
                        <button
                          key={b.code}
                          type="button"
                          role="radio"
                          aria-checked={base?.code === b.code}
                          className="sandwich__bread"
                          onClick={() => pickBase(b)}
                        >
                          {b.label}
                          {base?.code === b.code ? ` · ${formatKcal(baseGrams)} g` : ''}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </section>

                <div className="addfood__head">
                  <h2 id="lleva">Lo que lleva</h2>
                  {lines.length ? <span>{lines.length === 1 ? '1 elegido' : `${lines.length} elegidos`}</span> : null}
                </div>
              </>
            )}

            <div className="rk-search-row">
              <SearchField
                label="Buscar ingrediente"
                placeholder="Cualquier ingrediente: tortilla, atún…"
                value={query}
                onChange={setQuery}
                inputRef={searchRef}
                onFocus={() => {
                  setFocused(true);
                  // La cabecera se pliega a una línea: el buscador, arriba del todo.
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

            {searchMode ? (
              results ? (
                results.length > 0 ? (
                  <section aria-label={`Añadir a tu ${what}`}>
                    <h2 className="addfood__group">Añadir a tu {what}</h2>
                    <ul className="addfood__rows">
                      {results.map((f) => {
                        const isOn = chosen.has(f.id);
                        return (
                          <li key={f.id} className={`addfood__row${isOn ? ' is-on' : ''}`}>
                            <div className="addfood__row-line">
                              <FoodIcon name={f.name} size={40} />
                              <span className="rk-row__main">
                                <span className="rk-row__title">{f.name}</span>
                                <span className="rk-row__sub">
                                  {f.brand ? `${f.brand} · ` : ''}
                                  {formatKcal(defaultGramsOf(f))} {f.isLiquid ? 'ml' : 'g'} ·{' '}
                                  {formatKcal((f.kcalPer100 * defaultGramsOf(f)) / 100)} kcal
                                </span>
                              </span>
                              <button
                                type="button"
                                className="rk-iconbtn"
                                aria-pressed={isOn}
                                aria-label={`${isOn ? 'Quitar' : 'Añadir'} ${f.name}`}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => pickResult(f)}
                              >
                                <Icon d={isOn ? PATHS.check : PATHS.plusCircle} size={26} stroke={isOn ? 2.6 : 1.8} />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ) : (
                  <p className="rk-note">Nada con «{query.trim()}» en el catálogo.</p>
                )
              ) : null
            ) : (
              (data?.groups ?? []).map((g) => (
                <section key={g.code} className="sandwich__group" aria-labelledby={`g-${g.code}`}>
                  <h3 id={`g-${g.code}`}>{g.label}</h3>
                  <div className="sandwich__tiles">
                    {g.foods.map((f) => {
                      const g2 = chosen.get(f.id);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          className="sandwich__tile"
                          aria-pressed={g2 !== undefined}
                          aria-label={`${f.name}, ${formatKcal(g2 ?? defaultGramsOf(f))} g`}
                          onClick={() => toggle(f)}
                        >
                          <FoodIcon
                            name={f.name}
                            size={50}
                            style={g2 !== undefined ? { boxShadow: '0 0 0 2.5px var(--brio-tint)' } : undefined}
                          />
                          <span className="sandwich__tile-name">{f.name.replace(/\s*\([^)]*\)/g, '')}</span>
                          <span className={`sandwich__tile-g${g2 !== undefined ? ' is-on' : ''}`}>
                            {formatKcal(g2 ?? defaultGramsOf(f))} g
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </div>
        ) : (
          <div className="rk-sheet sandwich sandwich--review">
            <span className="rk-grab" aria-hidden="true" />
            <div className="rk-sheetbar">
              <button type="button" className="rk-back" onClick={() => setStep('build')}>
                <Icon d={PATHS.back} size={20} stroke={2.4} />
                {kindInfo(kind).label}
              </button>
              <span className="rk-sheetbar__title">Revisar</span>
              <span />
            </div>

            <div className="sandwich__summary">
              {preview(120)}
              <label className="sandwich__name">
                <span className="rk-visually-hidden">Nombre</span>
                <textarea
                  value={name}
                  rows={3}
                  maxLength={120}
                  enterKeyHint="done"
                  onKeyDown={(e) => {
                    // Un nombre es una línea: intro cierra el teclado.
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  onChange={(e) => {
                    setName(e.target.value);
                    setNameTouched(true);
                  }}
                />
                <Icon d={PATHS.pencil} size={16} stroke={2} />
              </label>
              <span className="sandwich__summary-line">
                <strong>{formatKcal(totals.kcal)} kcal</strong> · P {formatKcal(totals.protein)} g · HC{' '}
                {formatKcal(totals.carbs)} g · G {formatKcal(totals.fat)} g
              </span>
            </div>

            <section aria-labelledby="cantidades">
              <h2 id="cantidades" className="addfood__group">
                Cantidades
              </h2>
              <ul className="addfood__rows">
                {items.map((it) => (
                  <li key={it.key} className="addfood__row">
                    <div className="addfood__row-line sandwich__qty">
                      <FoodIcon name={it.name} size={38} />
                      <span className="rk-row__main">
                        <span className="rk-row__title">{it.name}</span>
                        <span className="rk-row__sub">{formatKcal(it.kcal)} kcal</span>
                      </span>
                      <span className="sandwich__stepper" role="group" aria-label={`Cantidad de ${it.name}`}>
                        <button type="button" aria-label={`Menos ${it.name}`} onClick={() => stepGrams(it.key, -1)}>
                          −
                        </button>
                        <span aria-live="polite">{formatKcal(it.quantityG)} g</span>
                        <button type="button" aria-label={`Más ${it.name}`} onClick={() => stepGrams(it.key, 1)}>
                          +
                        </button>
                      </span>
                      {it.key === 'base' ? (
                        <span className="sandwich__remove-gap" aria-hidden="true" />
                      ) : (
                        <button
                          type="button"
                          className="addfood__tray-remove"
                          aria-label={`Quitar ${it.name}`}
                          onClick={() => remove(it.key)}
                        >
                          <Icon d={PATHS.close} size={14} stroke={2.6} />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <ul className="addfood__rows">
              <li>
                <button type="button" className="sandwich__save" aria-pressed={save} onClick={() => setSave((v) => !v)}>
                  <span className="rk-row__main">
                    <span className="rk-row__title">Guardar en mis recetas</span>
                    <span className="rk-row__sub">
                      {save
                        ? 'Cuenta como un solo alimento y la próxima vez sale al buscarlo'
                        : 'Se apuntan el pan y cada ingrediente por separado'}
                    </span>
                  </span>
                  <Switch on={save} />
                </button>
              </li>
            </ul>
          </div>
        )}
      </IonContent>

      {step === 'build' ? (
        <div className="addfood__bar">
          <span className="rk-row__main">
            <span className="addfood__bar-count">
              {base ? `Pan${lines.length ? ` + ${lines.length}` : ''} · ${formatKcal(totals.kcal)} kcal` : 'Elige la base'}
            </span>
            <span className="rk-row__sub addfood__bar-sub">{formatKcal(grams)} g</span>
          </span>
          <button
            type="button"
            className="rk-btn"
            disabled={!base}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              dismissKeyboard();
              setStep('review');
              void contentRef.current?.scrollToTop(0);
            }}
          >
            Revisar
          </button>
        </div>
      ) : (
        <div className="sandwich__cta">
          <button type="button" className="rk-btn" disabled={!base || busy} onClick={() => void add()}>
            {busy ? 'Guardando…' : `Añadir ${toMeal(mealLabel)} · ${formatKcal(totals.kcal)} kcal`}
          </button>
        </div>
      )}
    </IonModal>
  );
}

/** Proteína · Hidratos · Grasa en tres cajitas. */
function Macros({ protein, carbs, fat }: { protein: number; carbs: number; fat: number }) {
  return (
    <div className="sandwich__macros">
      <span>
        <strong>{formatKcal(protein)} g</strong>
        Proteína
      </span>
      <span>
        <strong>{formatKcal(carbs)} g</strong>
        Hidratos
      </span>
      <span>
        <strong>{formatKcal(fat)} g</strong>
        Grasa
      </span>
    </div>
  );
}

/**
 * Cómo va quedando: el dibujo de la base en grande y, encima, los dibujos de
 * lo que lleva (hasta cuatro) en una fila que se solapa.
 */
function Preview({ base, lines, size, kind }: { base: SandwichBase | null; lines: SandwichLine[]; size: number; kind: Kind }) {
  const small = Math.round(size * 0.34);
  const shown = lines.slice(0, 4);
  return (
    <span
      className="sandwich__preview"
      style={{ width: size, height: size }}
      role="img"
      aria-label={base ? sandwichName(base, lines) : 'Sin base'}
    >
      <FoodIcon icon={kindInfo(kind).icon} size={size} shape="square" style={{ borderRadius: Math.round(size * 0.22) }} />
      {shown.length ? (
        <span className="sandwich__preview-top" aria-hidden="true">
          {shown.map((l, i) => (
            <FoodIcon
              key={l.food.id}
              name={l.food.name}
              size={small}
              style={{ marginLeft: i ? -Math.round(small * 0.3) : 0, border: '2px solid #FFFFFF' }}
            />
          ))}
        </span>
      ) : null}
    </span>
  );
}
