import { useEffect, useMemo, useRef, useState } from 'react';
import { IonContent, IonModal, IonPage } from '@ionic/react';
import { toast } from '@/lib/toast';
import { ErrorState } from '@/components/ux';
import { formatDuration, formatNumber, todayIn } from '../format';
import { useBrioStore } from '../brio.store';
import { weekDots } from '../today/today-visuals';
import { shiftMonth, monthStart } from '../today/month';
import { Dot } from '../today/TodayVisuals';
import { BackLink, LargeTitle, NavRow, SectionHeader, SheetBar, Switch } from '../ui/kit';
import { monthStats, monthWeeks, monthsBack, type MonthStats } from './month-stats';
import { renderMonthCard, type CardData } from './month-card';
import { shareImage } from './share-image';
import { useMonthData } from './use-month-stats';
import '../today/week-picker.css';
import './stats.css';

const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const monthTitle = (first: string) =>
  `${MONTH_NAMES[Number(first.slice(5, 7)) - 1][0].toUpperCase()}${MONTH_NAMES[Number(first.slice(5, 7)) - 1].slice(1)} ${first.slice(0, 4)}`;
const hm = (minutes: number) => (minutes ? formatDuration(minutes * 60) : '0 min');
const kmText = (km: number) => `${formatNumber(km, km % 1 ? 1 : 0)} km`;

/** Cifras del mes en el orden en que se enseñan (la tarjeta para compartir usa las primeras). */
function statCells(s: MonthStats, opts: { weight: boolean; kcal: boolean }): { label: string; value: string }[] {
  const out = [
    { label: s.workouts === 1 ? 'entreno' : 'entrenos', value: String(s.workouts) },
    { label: 'entrenando', value: hm(s.minutes) },
    { label: 'kilómetros', value: kmText(s.km) },
    { label: 'días con entreno', value: String(s.trainedDays) },
  ];
  if (opts.kcal) out.push({ label: 'kcal de entreno', value: formatNumber(s.kcalBurned, 0) });
  if (opts.weight && s.weightEnd !== null) {
    out.push({
      label: s.weightDelta !== null ? `peso (${s.weightDelta > 0 ? '+' : s.weightDelta < 0 ? '−' : ''}${formatNumber(Math.abs(s.weightDelta), 1)} kg)` : 'peso',
      value: `${formatNumber(s.weightEnd, 1)} kg`,
    });
  }
  return out;
}

/**
 * Estadísticas: el mes por semanas, con los mismos checks que la tira de Hoy,
 * y lo que has hecho (entrenos, tiempo, km, calorías, peso). Se puede ir a
 * cualquier mes y compartir una tarjeta en Instagram.
 */
export function MonthStatsView() {
  const profile = useBrioStore((s) => s.profile);
  const today = todayIn(profile?.timezone ?? 'Europe/Madrid');
  const thisMonth = monthStart(today);
  const [month, setMonth] = useState(thisMonth);
  const { data, loading, error } = useMonthData(month);
  const [sharing, setSharing] = useState(false);
  const [showWeight, setShowWeight] = useState(false);
  const [showKcal, setShowKcal] = useState(false);
  const [preview, setPreview] = useState<{ url: string; blob: Blob } | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => monthWeeks(month), [month]);
  // De izquierda a derecha en el tiempo: los meses viejos a la izquierda y el actual a la derecha.
  const months = useMemo(() => monthsBack(today, 24).reverse(), [today]);
  const strip = useRef<HTMLDivElement>(null);
  const stats = useMemo(() => (data ? monthStats(month, data.plan, data.progress) : null), [data, month]);
  const canNext = shiftMonth(month, 1) <= thisMonth;

  // La tira se abre en el mes actual (a la derecha) y sigue al mes elegido.
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const on = el.querySelector<HTMLElement>('[aria-selected="true"]');
    if (on) el.scrollLeft = on.offsetLeft - el.clientWidth / 2 + on.offsetWidth / 2;
  }, [month]);

  const dotsOf = (days: { day: string }[]) =>
    weekDots(
      days.map((d) => data?.plan.get(d.day) ?? { day: d.day, status: 'FREE' as const }),
      today,
    );

  function cardData(): CardData | null {
    if (!stats || !data) return null;
    return {
      title: monthTitle(month),
      subtitle: `${stats.workouts} ${stats.workouts === 1 ? 'entreno' : 'entrenos'} · ${hm(stats.minutes)}`,
      weeks: rows.map((r) => {
        const dots = dotsOf(r.days);
        return { label: `S${r.isoWeek}`, days: r.days.map((d, i) => (d.inMonth ? { n: Number(d.day.slice(8)), dot: dots[i] } : null)) };
      }),
      stats: statCells(stats, { weight: showWeight, kcal: showKcal }),
    };
  }

  async function openShare() {
    const card = cardData();
    if (!card) return;
    setSharing(true);
    setBusy(true);
    try {
      const blob = await renderMonthCard(card);
      setPreview({ url: URL.createObjectURL(blob), blob });
    } catch {
      toast.error('No se pudo crear la imagen');
      setSharing(false);
    } finally {
      setBusy(false);
    }
  }

  /** Cambia lo que sale en la tarjeta y la vuelve a dibujar. */
  async function redraw(next: { weight?: boolean; kcal?: boolean }) {
    const w = next.weight ?? showWeight;
    const k = next.kcal ?? showKcal;
    if (next.weight !== undefined) setShowWeight(w);
    if (next.kcal !== undefined) setShowKcal(k);
    if (!stats || !data) return;
    const base = cardData();
    if (!base) return;
    const blob = await renderMonthCard({ ...base, stats: statCells(stats, { weight: w, kcal: k }) });
    setPreview((p) => {
      if (p) URL.revokeObjectURL(p.url);
      return { url: URL.createObjectURL(blob), blob };
    });
  }

  function closeShare() {
    setSharing(false);
    setPreview((p) => {
      if (p) URL.revokeObjectURL(p.url);
      return null;
    });
  }

  async function share() {
    if (!preview) return;
    setBusy(true);
    try {
      const r = await shareImage(preview.blob, {
        filename: `brio-${month.slice(0, 7)}.png`,
        title: `Mi ${monthTitle(month)} en Brío`,
        text: `Mi ${monthTitle(month)} en Brío`,
      });
      if (r === 'saved') toast.success('Imagen guardada', 'Súbela a Instagram desde tus descargas o fotos.');
    } catch {
      toast.error('No se pudo compartir');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="stats">
        <div className="stats__months" role="tablist" aria-label="Meses" ref={strip}>
          {months.map((m, i) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={m === month}
              className={`stats__month${m === month ? ' is-on' : ''}`}
              style={{ ['--i' as string]: months.length - 1 - i }}
              onClick={() => setMonth(m)}
            >
              <span>{MONTH_SHORT[Number(m.slice(5, 7)) - 1]}</span>
              {i === 0 || m.slice(0, 4) !== months[i - 1].slice(0, 4) ? <small>{m.slice(0, 4)}</small> : null}
            </button>
          ))}
        </div>

        <div className="wpick__head">
          <button type="button" className="rk-iconbtn" aria-label="Mes anterior" onClick={() => setMonth(shiftMonth(month, -1))}>
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button type="button" className="wpick__title" disabled={month === thisMonth} onClick={() => setMonth(thisMonth)}>
            <span>{monthTitle(month)}</span>
            {month !== thisMonth ? <span className="wpick__back">Volver a este mes</span> : null}
          </button>
          <button type="button" className="rk-iconbtn" aria-label="Mes siguiente" disabled={!canNext} onClick={() => setMonth(shiftMonth(month, 1))}>
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>

        {error ? (
          <ErrorState message="No se pudieron cargar las estadísticas. Comprueba tu conexión." />
        ) : (
          <>
            <section
              className={`stats__month-card${loading && !data ? ' is-loading' : ''}`}
              aria-label={`Calendario de ${monthTitle(month)}`}
              aria-busy={loading && !data}
            >
              <div className="wpick__letters" aria-hidden="true">
                {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((l) => (
                  <span key={l}>{l}</span>
                ))}
              </div>
              <div className="stats__calendar" role="group" aria-label={monthTitle(month)}>
                {rows.flatMap((r, ri) => {
                  const dots = dotsOf(r.days);
                  return r.days.map((d, i) =>
                    d.inMonth ? (
                      <span
                        key={d.day}
                        className={`wpick__cell stats__day${dots[i].isToday ? ' is-today' : ''}`}
                        style={{ ['--c' as string]: ri * 7 + i }}
                        aria-label={`${Number(d.day.slice(8))}, ${dots[i].label}`}
                      >
                        <span className="wpick__n">{Number(d.day.slice(8))}</span>
                        <Dot d={dots[i]} />
                      </span>
                    ) : (
                      <span key={d.day} aria-hidden="true" />
                    ),
                  );
                })}
              </div>
            </section>

            {stats ? (
              <>
                <section className="rk-section" aria-labelledby="cifras">
                  <SectionHeader id="cifras">El mes en cifras</SectionHeader>
                  <div className="stats__grid">
                    <div className="stats__cell">
                      <strong>{stats.workouts}</strong>
                      <span>{stats.workouts === 1 ? 'entreno' : 'entrenos'}</span>
                    </div>
                    <div className="stats__cell">
                      <strong>{hm(stats.minutes)}</strong>
                      <span>entrenando</span>
                    </div>
                    <div className="stats__cell">
                      <strong>{kmText(stats.km)}</strong>
                      <span>kilómetros</span>
                    </div>
                    <div className="stats__cell">
                      <strong>{stats.trainedDays}</strong>
                      <span>días con entreno</span>
                    </div>
                    <div className="stats__cell">
                      <strong>{formatNumber(stats.kcalBurned, 0)}</strong>
                      <span>kcal de entreno</span>
                    </div>
                    <div className="stats__cell">
                      <strong>{stats.avgKcalIn !== null ? formatNumber(stats.avgKcalIn, 0) : '—'}</strong>
                      <span>kcal al día de media{stats.daysLogged ? ` (${stats.daysLogged} días)` : ''}</span>
                    </div>
                    <div className="stats__cell stats__cell--wide">
                      <strong>{stats.weightEnd !== null ? `${formatNumber(stats.weightEnd, 1)} kg` : '—'}</strong>
                      <span>
                        {stats.weightEnd === null
                          ? 'peso: sin pesadas este mes'
                          : stats.weightDelta === null
                            ? 'peso (una sola pesada)'
                            : `peso · ${stats.weightDelta > 0 ? '+' : stats.weightDelta < 0 ? '−' : ''}${formatNumber(Math.abs(stats.weightDelta), 1)} kg en el mes`}
                      </span>
                    </div>
                  </div>
                </section>

                {stats.sports.length ? (
                  <section className="rk-section" aria-labelledby="deportes">
                    <SectionHeader id="deportes">Lo que más has hecho</SectionHeader>
                    <ul className="rk-list">
                      {stats.sports.slice(0, 5).map((s) => (
                        <li key={s.name} className="rk-row">
                          <span className="rk-row__main">
                            <span className="rk-row__title">{s.name}</span>
                            <span className="rk-row__sub">
                              {hm(s.minutes)}
                              {s.km ? ` · ${kmText(s.km)}` : ''}
                            </span>
                          </span>
                          <span className="rk-row__value">
                            {s.count} {s.count === 1 ? 'vez' : 'veces'}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {stats.bestWeek ? (
                      <p className="rk-note">
                        Tu mejor semana fue la {stats.bestWeek.isoWeek}, con {stats.bestWeek.workouts} {stats.bestWeek.workouts === 1 ? 'entreno' : 'entrenos'}.
                      </p>
                    ) : null}
                  </section>
                ) : (
                  <p className="rk-note">No hay entrenos registrados en {monthTitle(month).toLowerCase()}.</p>
                )}

                <button type="button" className="rk-btn stats__share" disabled={busy} onClick={() => void openShare()}>
                  <svg
                    aria-hidden="true"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <path d="M17.5 6.5h.01" />
                  </svg>
                  Compartir en Instagram
                </button>
              </>
            ) : null}
          </>
        )}
      </div>

      <IonModal isOpen={sharing} onDidDismiss={closeShare} className="rk-modal-full">
        <IonContent>
          <div className="rk-sheet stats__sheet">
            <SheetBar title="Compartir" cancelLabel="Cerrar" onCancel={closeShare} />
            {preview ? (
              <img className="stats__preview" src={preview.url} alt={`Tarjeta de ${monthTitle(month)} para compartir`} />
            ) : (
              <div className="stats__preview stats__preview--loading" aria-busy="true" />
            )}
            <div className="rk-list">
              <button type="button" className="rk-row conn__toggle" aria-pressed={showKcal} onClick={() => void redraw({ kcal: !showKcal })}>
                <span className="rk-row__main rk-row__title">Enseñar las kcal de entreno</span>
                <Switch on={showKcal} />
              </button>
              <button type="button" className="rk-row conn__toggle" aria-pressed={showWeight} onClick={() => void redraw({ weight: !showWeight })}>
                <span className="rk-row__main rk-row__title">Enseñar mi peso</span>
                <Switch on={showWeight} />
              </button>
            </div>
            <button type="button" className="rk-btn stats__send" disabled={busy || !preview} onClick={() => void share()}>
              {busy ? 'Un momento…' : 'Compartir'}
            </button>
            <p className="rk-note">Se abre el menú de tu móvil: elige Instagram (historias, publicación o mensaje).</p>
          </div>
        </IonContent>
      </IonModal>
    </>
  );
}

/** La misma vista, como pantalla propia (enlaces y rutas de antes). */
export default function EstadisticasPage() {
  return (
    <IonPage>
      <IonContent>
        <div className="rk-screen">
          <NavRow back={<BackLink label="Progreso" fallback="/tabs/progress" />} />
          <LargeTitle sub="Tu mes de un vistazo">Estadísticas</LargeTitle>
          <MonthStatsView />
        </div>
      </IonContent>
    </IonPage>
  );
}
