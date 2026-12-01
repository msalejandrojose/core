import { LiveWorkoutBanner } from './live/LiveWorkoutBanner';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useHistory } from 'react-router-dom';
import {
  IonContent,
  IonPage,
  IonRefresher,
  IonRefresherContent,
  useIonAlert,
  useIonViewWillEnter,
} from '@ionic/react';
import { isApiError, type DaySummary, type MealType } from './api';
import { DayChecklist } from './today/DayChecklist';
import type { Meal } from './plan/menu.api';
import { useDayMenu } from './plan/use-day-menu';
import { suggestionFor, type Suggestion } from './today/suggestion';
import {
  MEAL_ORDER,
  formatKcal,
  hourIn,
  joinNames,
  dayLabel,
  longDate,
  timeIn,
  mealForHour,
  mealLabel,
  todayIn,
} from './format';
import { useBrioStore } from './brio.store';
import { useRegisterStore } from './register.store';
import { useHabitsStore } from './habits.store';
import { deleteWorkoutOptimistic, logMealsOptimistic, logMenuMealOptimistic, undoMealsOptimistic } from './optimistic';
import { tapSuccess } from './haptics';
import { FoodIcon } from './ui/food-icons';
import { Icon } from './ui/kit';
import { PATHS } from './ui/paths';
import { FirstDay } from './FirstDay';
import { isFirstDay } from './first-day';
import { ErrorState, SkeletonList } from '@/components/ux';
import { useUnreadStore } from '@/features/notifications/notifications.store';
import { snackbar } from '@/lib/snackbar';
import { toast } from '@/lib/toast';
import './brio.css';
import { RecoveryRow } from './pages/RecoveryRow';
import { TomorrowRow } from './plan/TomorrowRow';
import { WeekPlanCard } from './plan/WeekPlanCard';
import './plan/plan.css';
import { pendingSessions, usePlanWeekData, type PlannedSession } from './plan/plan.api';
import { PlannedWorkoutDialog } from './today/PlannedWorkoutDialog';
import { useRecentHealth } from './profile/garmin.api';
import { DayRingsCard, TodayWorkoutCard, type DoneWorkout } from './today/TodayVisuals';
import { WeekPicker } from './today/WeekPicker';
import { dayRings, greeting } from './today/today-visuals';
import { DaySwipe } from './today/DaySwipe';
import { ProgressRow } from './today/ProgressRow';
import { useAuthStore } from '@/store/auth.store';
import { widgetSnapshot } from './widgets/widget-snapshot';
import { pushWidgetSnapshot } from './widgets/widgets.native';
import './today.css';

/** Mensaje en pasado tras registrar una comida, con su género. */
const MEAL_LOGGED: Record<MealType, string> = {
  BREAKFAST: 'Desayuno registrado',
  LUNCH: 'Comida registrada',
  SNACK: 'Merienda registrada',
  DINNER: 'Cena registrada',
};

/** "¿Te faltan la comida y la merienda? Añádelas con el +." */
function missedText(missed: MealType[]): string {
  const withArticle = missed.map(
    (t) => `${t === 'BREAKFAST' ? 'el' : 'la'} ${mealLabel(t).toLowerCase()}`,
  );
  if (missed.length === 1) {
    return `¿Te falta ${withArticle[0]}? ${missed[0] === 'BREAKFAST' ? 'Añádelo' : 'Añádela'} con el +.`;
  }
  const masculine = missed.includes('BREAKFAST');
  return `¿Te faltan ${joinNames(withArticle)}? ${masculine ? 'Añádelos' : 'Añádelas'} con el +.`;
}

/** Comidas sin registrar hoy, empezando por la que toca a esta hora. */
function pendingMeals(summary: DaySummary, hour: number): MealType[] {
  const logged = new Set(summary.meals.map((m) => m.mealType));
  const now = MEAL_ORDER.indexOf(mealForHour(hour));
  return MEAL_ORDER.filter((t, i) => i >= now && !logged.has(t));
}

/** Fecha corta para la cabecera con flechas: «miércoles, 18 nov». */
function shortDate(day: string): string {
  return new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(`${day}T12:00:00Z`))
    .replace('.', '');
}

/** Título de un día que no es hoy: «Ayer», «Lunes» (esta semana) o «3 nov». */
function pastTitle(day: string, today: string): string {
  const diff = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${day}T12:00:00Z`)) / 86_400_000);
  if (diff > 1 && diff < 7) {
    const wd = new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
    return wd.charAt(0).toUpperCase() + wd.slice(1);
  }
  return dayLabel(day, today);
}

/**
 * Hoy (lienzo "Hoy"). Arriba, de un vistazo: la semana del plan, los anillos
 * del día (comida, entreno, pasos) con los macros y el entreno de hoy en
 * grande. Luego lo que toca comer con lo de siempre listo para registrar de un
 * toque, la recuperación, tu día y lo de mañana.
 *
 * Recuperación es una estimación con tu reloj y tu carga; "Mañana" sale de tu plan.
 */
export default function TodayPage() {
  const profile = useBrioStore((s) => s.profile);
  const profileStatus = useBrioStore((s) => s.profileStatus);
  const needsOnboarding = useBrioStore((s) => s.needsOnboarding);
  const day = useBrioStore((s) => s.day);
  const summary = useBrioStore((s) => s.summary);
  const dayStatus = useBrioStore((s) => s.dayStatus);
  const loadProfile = useBrioStore((s) => s.loadProfile);
  const loadDay = useBrioStore((s) => s.loadDay);
  const refreshDay = useBrioStore((s) => s.refreshDay);
  const goToToday = useBrioStore((s) => s.goToToday);
  const stepDay = useBrioStore((s) => s.stepDay);
  const openRegister = useRegisterStore((s) => s.open);
  /** Sesión planificada abierta («qué toca» con Empezar o Cancelar). */
  const [plannedOpen, setPlannedOpen] = useState<PlannedSession | null>(null);
  const habitsByMeal = useHabitsStore((s) => s.byMeal);
  const loadHabits = useHabitsStore((s) => s.load);
  const invalidateHabits = useHabitsStore((s) => s.invalidate);
  const unread = useUnreadStore((s) => s.unread);
  const [logging, setLogging] = useState(false);

  const timezone = profile?.timezone ?? 'Europe/Madrid';
  const today = todayIn(timezone);
  const firstName = useAuthStore((s) => s.user?.firstName ?? null);
  /** El día que se ve: hoy, o el que elijas con las flechas o la semana. */
  const isToday = day === today;
  const { data: week, reload: reloadWeek } = usePlanWeekData(day);
  // Lo que planificaste en Comida para este día: aparece en «Tu día» hasta que lo apuntas.
  const { meals: menuMeals, reload: reloadMenu } = useDayMenu(day);
  useIonViewWillEnter(reloadMenu);
  const menuByMeal = useMemo(
    () =>
      Object.fromEntries(
        menuMeals.filter((m) => m.items?.length).map((m) => [m.meal, { name: joinNames(m.items!.map((i) => i.name)), kcal: m.kcal }]),
      ) as Partial<Record<MealType, { name: string; kcal: number }>>,
    [menuMeals],
  );
  async function logMenuMeal(type: MealType) {
    const planned = menuMeals.find((m) => m.meal === type);
    if (!planned) return;
    try {
      // Sale en «Tu día» al instante; si falla, vuelve a como estaba.
      void tapSuccess();
      await logMenuMealOptimistic(day, type as Meal, planned);
      toast.success(`${mealLabel(type)} apuntada`, 'Del menú que planificaste.');
    } catch (e) {
      toast.error('No se pudo apuntar', isApiError(e) ? e.message : undefined);
    }
  }
  const [askDelete] = useIonAlert();
  const health = useRecentHealth();

  useEffect(() => {
    if (profileStatus === 'idle') void loadProfile();
  }, [profileStatus, loadProfile]);

  // Sin perfil → alta. Se navega desde un efecto y la página sigue pintando su
  // IonPage: un <Redirect> en lugar de la página deja al router de Ionic sin
  // elemento de página (falla `isViewVisible`) y la pila acaba descolocada.
  const history = useHistory();
  const toOnboarding = profileStatus === 'ready' && needsOnboarding;
  useEffect(() => {
    if (toOnboarding) history.replace('/alta/perfil');
  }, [toOnboarding, history]);

  useEffect(() => {
    if (profileStatus === 'ready' && !needsOnboarding && dayStatus === 'idle') {
      void loadDay();
    }
  }, [profileStatus, needsOnboarding, dayStatus, loadDay]);

  // A medianoche, si estabas viendo «hoy», pasa al nuevo hoy. Si estabas en
  // otro día lo respeta; ni el futuro ni un día por delante de hoy.
  const lastToday = useRef(today);
  useEffect(() => {
    const prev = lastToday.current;
    lastToday.current = today;
    if (dayStatus !== 'ready') return;
    if ((prev !== today && day === prev) || day > today) void goToToday();
  }, [dayStatus, day, today, goToToday]);

  const pending = useMemo(
    () => (summary && isToday ? pendingMeals(summary, hourIn(timezone)) : []),
    [summary, timezone, isToday],
  );
  const next = pending[0] ?? null;
  // Comidas de antes de esta hora que se quedaron sin registrar.
  const missed = summary
    ? MEAL_ORDER.filter(
        (t) =>
          !pending.includes(t) && !summary.meals.some((m) => m.mealType === t),
      )
    : [];

  useEffect(() => {
    for (const type of pending) void loadHabits(type);
  }, [pending, loadHabits]);

  // Los widgets de la pantalla de inicio (iOS) enseñan lo mismo que esta cabecera.
  const todayPlanDay = week?.days.find((d) => d.day === today) ?? null;
  const widgetDiet = week?.diet?.find((d) => d.day === today) ?? null;
  const todaySteps = health?.days.find((d) => d.day === today)?.steps ?? null;
  useEffect(() => {
    if (!isToday || !summary || !week || summary.day !== today) return;
    pushWidgetSnapshot(
      widgetSnapshot({
        day: today,
        totals: summary.totals,
        done: summary.sessions.map((x) => ({
          name: x.activityTypeName,
          kind: x.kind ?? 'OTHER',
          code: x.activityTypeCode,
          durationSec: x.durationSec,
          kcal: x.kcalBurned,
        })),
        plan: todayPlanDay,
        week: week.days,
        steps: todaySteps,
        macroTargets: {
          proteinG: widgetDiet?.proteinG ?? profile?.proteinTargetG ?? null,
          carbsG: widgetDiet?.carbsG ?? profile?.carbsTargetG ?? null,
          fatG: widgetDiet?.fatG ?? profile?.fatTargetG ?? null,
        },
      }),
    );
  }, [isToday, summary, week, today, todayPlanDay, widgetDiet, todaySteps, profile]);

  if (toOnboarding) {
    return (
      <IonPage>
        <IonContent />
      </IonPage>
    );
  }

  const suggestion = next ? suggestionFor(next, habitsByMeal[next]) : null;
  const firstDay = isFirstDay(profile, today, timezone);
  const totals = summary?.totals;
  const remaining = totals?.kcalRemaining ?? null;

  // Cabecera visual: semana, anillos del día y el entreno de hoy.
  const todayPlan = week?.days.find((d) => d.day === day) ?? null;
  const todayDiet = week?.diet?.find((d) => d.day === day) ?? null;
  const plannedTitle =
    todayPlan?.planned && todayPlan.planned.load !== 'REST' ? (todayPlan.planned.title ?? null) : null;
  const activeMinutes = Math.round((summary?.sessions ?? []).reduce((m, x) => m + x.durationSec, 0) / 60);
  const steps = health?.days.find((d) => d.day === day)?.steps ?? null;
  const rings = totals
    ? dayRings({
        totals,
        activeMinutes,
        plannedMinutes: todayPlan?.planned?.load === 'REST' ? null : (todayPlan?.planned?.plannedDurationMin ?? null),
        steps,
      })
    : [];
  const macroTargets = {
    // Los de tu objetivo de peso, como las kcal; los del plan de entrenos solo si no hay perfil.
    proteinG: profile?.proteinTargetG ?? todayDiet?.proteinG ?? null,
    carbsG: profile?.carbsTargetG ?? todayDiet?.carbsG ?? null,
    fatG: profile?.fatTargetG ?? todayDiet?.fatG ?? null,
  };

  /** Borrar un entreno del día, tras confirmarlo. Se quita también de la semana. */
  function deleteWorkout(w: DoneWorkout) {
    void askDelete({
      header: `¿Eliminar «${w.name}»?`,
      message: 'Se quita de este día y de tus estadísticas.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: () => {
            void (async () => {
              try {
                // Desaparece de la lista al instante; si el servidor falla, vuelve.
                await deleteWorkoutOptimistic(w.id, day);
                reloadWeek();
                void tapSuccess();
                toast.success('Entreno eliminado');
              } catch {
                toast.error('No se pudo eliminar');
              }
            })();
          },
        },
      ],
    });
  }

  async function logSuggestion(s: Suggestion) {
    setLogging(true);
    try {
      // La comida aparece en «Tu día» al instante; la petición va detrás.
      const created = await logMealsOptimistic(s.items, s.mealType);
      invalidateHabits();
      void tapSuccess();
      const kcal = created.reduce((sum, e) => sum + e.kcal, 0);
      snackbar.undo(
        `${MEAL_LOGGED[s.mealType]} · ${formatKcal(kcal)} kcal`,
        async () => {
          await undoMealsOptimistic(created.map((c) => c.id), day);
          invalidateHabits();
        },
        { tone: 'food', icon: 'food', undone: 'Comida quitada' },
      );
    } catch {
      toast.error('No se pudo registrar');
    } finally {
      setLogging(false);
    }
  }

  return (
    <IonPage>
      <IonContent>
        <IonRefresher
          slot="fixed"
          onIonRefresh={async (e) => {
            invalidateHabits();
            await Promise.all([loadProfile(), refreshDay()]);
            e.detail.complete();
          }}
        >
          <IonRefresherContent />
        </IonRefresher>

        <div className="rk-screen today">
          <header className="today-head">
            <div className="today-head__row">
              <div className="today-nav">
                <button
                  type="button"
                  className="today-nav__arrow"
                  aria-label="Día anterior"
                  onClick={() => void stepDay(-1)}
                >
                  <Icon d={PATHS.back} size={16} stroke={2.6} />
                </button>
                <span className="today-head__kicker" aria-live="polite" aria-label={longDate(day)}>
                  {shortDate(day)}
                </span>
                <button
                  type="button"
                  className="today-nav__arrow"
                  aria-label="Día siguiente"
                  disabled={isToday}
                  onClick={() => void stepDay(1)}
                >
                  <Icon d={PATHS.forward} size={16} stroke={2.6} />
                </button>
              </div>
              <div className="today-head__actions">
                {firstDay ? null : (
                  <Link
                    to="/tabs/today/avisos"
                    className="rk-iconbtn"
                    aria-label={
                      unread > 0 ? `Avisos, ${unread} sin leer` : 'Avisos'
                    }
                  >
                    <Icon d={PATHS.bell} />
                    {unread > 0 ? (
                      <span className="today-head__dot" aria-hidden="true" />
                    ) : null}
                  </Link>
                )}
                <Link to="/tabs/today/coach" className="rk-iconbtn" aria-label="Coach">
                  <Icon d={PATHS.chat} />
                </Link>
                <Link
                  to="/tabs/settings"
                  className="rk-iconbtn"
                  aria-label="Perfil"
                >
                  <span className="today-avatar" aria-hidden="true">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <circle cx="12" cy="9" r="4" />
                      <path d="M4 21a8 7 0 0 1 16 0z" />
                    </svg>
                  </span>
                </Link>
              </div>
            </div>
            {isToday ? (
              <h1 className={firstDay ? undefined : 'is-greeting'}>{firstDay ? 'Hoy' : greeting(hourIn(timezone), firstName)}</h1>
            ) : (
              <div className="today-past">
                <h1>{pastTitle(day, today)}</h1>
                <button type="button" className="today-past__back" onClick={() => void goToToday()}>
                  Volver a hoy
                </button>
              </div>
            )}
          </header>

          <LiveWorkoutBanner />

          {profileStatus === 'error' ? (
            // Sin perfil no se carga el día: sin esto se quedaba para siempre
            // en el esqueleto (API caída, URL inalcanzable o sin red).
            <ErrorState
              message="No se pudo conectar con Brío. Comprueba tu conexión e inténtalo de nuevo."
              onRetry={() => void loadProfile()}
            />
          ) : dayStatus === 'error' ? (
            <ErrorState
              message="No se pudo cargar el día."
              onRetry={() => void loadDay()}
            />
          ) : !summary || !totals ? (
            <SkeletonList rows={5} />
          ) : firstDay && isToday ? (
            <FirstDay profile={profile} summary={summary} />
          ) : (
            <>
              <WeekPicker week={week} today={today} selected={day} onSelect={(d) => void loadDay(d)} />

              <DaySwipe day={summary.day} canGoNext={!isToday} onStep={(d) => void stepDay(d)}>
                <DayRingsCard rings={rings} totals={totals} targets={macroTargets} />
              </DaySwipe>

              <TodayWorkoutCard
                day={todayPlan}
                doneMinutes={activeMinutes}
                done={(summary?.sessions ?? []).map((x) => ({
                  id: x.id,
                  name: x.activityTypeName,
                  kind: x.kind ?? 'OTHER',
                  code: x.activityTypeCode,
                  durationSec: x.durationSec,
                  kcal: x.kcalBurned,
                  to: `/tabs/today/entreno/${x.id}`,
                  info: {
                    startTime: x.startedAt ? timeIn(String(x.startedAt), timezone) : null,
                    distanceM: x.distanceM,
                    avgHeartRate: x.avgHeartRate,
                    rpe: x.rpe,
                    effort: x.effort,
                    sets: x.sets,
                    source: x.source,
                    notes: x.notes,
                  },
                }))}
                isToday={isToday}
                onDelete={deleteWorkout}
                onStart={() => openRegister('activity')}
                onPlanned={setPlannedOpen}
              />

              {isToday ? (
              <>

              <section aria-labelledby="ahora" className="rk-hero today-now">
                <span id="ahora" className="rk-kicker">
                  {next ? 'Ahora toca' : 'Hoy'}
                </span>
                {next ? (
                  <>
                    <div className="today-now__text">
                      <span className="today-now__title">
                        {mealLabel(next)}
                      </span>
                      <span className="today-now__body">
                        {remaining !== null && remaining > 0
                          ? `Te quedan ${formatKcal(remaining)} kcal.`
                          : 'Ya has llegado a tu objetivo de hoy.'}
                        {suggestion ? ' ¿Lo de siempre?' : ''}
                      </span>
                    </div>
                    {suggestion ? (
                      <>
                        <div className="today-now__pick">
                          <FoodIcon name={suggestion.items[0].name} size={40} />
                          <span className="rk-row__main">
                            <span className="today-now__pick-name">
                              {joinNames(suggestion.items.map((i) => i.name))}
                            </span>
                            <span className="rk-row__sub">
                              {formatKcal(suggestion.kcal)} kcal ·{' '}
                              {suggestion.count} veces
                            </span>
                          </span>
                        </div>
                        <div className="today-now__actions">
                          <button
                            type="button"
                            className="rk-btn rk-btn--small"
                            disabled={logging}
                            onClick={() => void logSuggestion(suggestion)}
                          >
                            Registrar
                          </button>
                          <button
                            type="button"
                            className="rk-btn rk-btn--soft rk-btn--small"
                            onClick={() => openRegister('meal', next)}
                          >
                            Otra
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="rk-btn rk-btn--small"
                        onClick={() => openRegister('meal', next)}
                      >
                        Añadir {mealLabel(next).toLowerCase()}
                      </button>
                    )}
                  </>
                ) : (
                  <div className="today-now__text">
                    <span className="today-now__title">
                      {missed.length ? 'Nada más por ahora' : 'Día completo'}
                    </span>
                    <span className="today-now__body">
                      {missed.length
                        ? missedText(missed)
                        : 'Has registrado todas las comidas de hoy.'}
                    </span>
                  </div>
                )}
              </section>
              <RecoveryRow />

              <DayChecklist
                summary={summary}
                isToday
                pending={pending}
                habitsByMeal={habitsByMeal}
                plannedWorkout={plannedTitle}
                plannedSessions={pendingSessions(todayPlan)}
                onPlanned={setPlannedOpen}
                timezone={timezone}
                menu={menuByMeal}
                onLogMenu={(type) => void logMenuMeal(type)}
                onAdd={(t) => openRegister('meal', t)}
                onAddWorkout={() => openRegister('activity')}
              />

              <TomorrowRow today={today} />
              </>
              ) : (
                <DayChecklist
                  summary={summary}
                  isToday={false}
                  pending={[]}
                  habitsByMeal={habitsByMeal}
                  plannedWorkout={null}
                  plannedSessions={pendingSessions(todayPlan)}
                  onPlanned={setPlannedOpen}
                  timezone={timezone}
                  menu={menuByMeal}
                  onLogMenu={(type) => void logMenuMeal(type)}
                  onAdd={(t) => openRegister('meal', t)}
                  onAddWorkout={() => openRegister('activity')}
                />
              )}

              {week ? <WeekPlanCard week={week} /> : null}

              <ProgressRow />
            </>
          )}
        </div>
        {plannedOpen ? <PlannedWorkoutDialog session={plannedOpen} isToday={isToday} onClose={() => setPlannedOpen(null)} /> : null}
      </IonContent>
    </IonPage>
  );
}
