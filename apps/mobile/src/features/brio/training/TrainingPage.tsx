import { IonContent, IonPage, IonRefresher, IonRefresherContent, useIonViewWillEnter } from '@ionic/react';
import { Link, useHistory } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { toast } from '@/lib/toast';
import { useRegisterStore } from '../register.store';
import { usePlanWeekData } from '../plan/plan.api';
import { useRoutines, type Routine } from '../routines/routines.api';
import { routineSummary } from '../routines/routine-draft';
import { useStartRoutine } from '../routines/use-start-routine';
import { emptyWorkout } from '../live/live-workout';
import { useLiveStore } from '../live/live.store';
import { MUSCLE_NAME } from '../performance/labels';
import { WeekTrainingChart } from './WeekTrainingChart';
import { Chevron, Icon, LargeTitle, SectionHeader } from '../ui/kit';
import { PATHS } from '../ui/paths';
import { SkeletonList } from '@/components/ux';
import { lastDoneLabel, pickToday, recentRoutines } from './today-pick';
import '../plan/plan.css';
import './training.css';

const PLAY = 'M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z';

/** Más cosas de la pestaña, en filas: planificar, semana tipo, rendimiento e historial. */
const MORE = [
  { to: '/tabs/entrenos/plan', title: 'Planificar la semana', sub: 'Qué entrenas cada día', icon: PATHS.copy },
  {
    to: '/tabs/entrenos/semana-tipo',
    title: 'Semana tipo',
    sub: 'Tus fijos de cada semana',
    icon: 'M7 3v3M17 3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 13h3M13 13h3M8 17h3',
  },
  { to: '/tabs/entrenos/rendimiento', title: 'Rendimiento', sub: 'Fuerza, músculos, cardio y carga', icon: 'M4 16l5-6 4 4 7-9' },
  { to: '/tabs/entrenos/rendimiento/ejercicios', title: 'Ejercicios', sub: 'Cómo se hace cada uno y tu evolución', icon: PATHS.book },
  { to: '/tabs/entrenos/rendimiento/entrenos', title: 'Historial', sub: 'Todos tus entrenos: ver, editar o borrar', icon: 'M5 6h14M5 12h14M5 18h9' },
] as const;

/** Chips de músculos de una rutina: los que más trabaja. */
function Muscles({ r }: { r: Routine }) {
  const top = r.muscles.filter((m) => m.share >= 0.08).slice(0, 4);
  if (!top.length) return null;
  return (
    <span className="tr-hero__muscles">
      {top.map((m) => (
        <span key={m.muscle} className={`tr-chip${m.primary ? ' is-main' : ''}`}>
          {MUSCLE_NAME[m.muscle] ?? m.muscle} {Math.round(m.share * 100)} %
        </span>
      ))}
    </span>
  );
}

/**
 * Pestaña Entrenos: lo que toca hoy arriba con un solo botón de empezar,
 * los atajos (entreno libre o apuntar uno hecho), la semana, las rutinas que
 * más usas con ▶ y, al final, planificar y rendimiento.
 */
export default function TrainingPage() {
  const history = useHistory();
  const open = useRegisterStore((s) => s.open);
  const live = useLiveStore((s) => s.workout);
  const startLive = useLiveStore((s) => s.set);
  const [anchor, setAnchor] = useState<string | undefined>();
  const { data: week, reload } = usePlanWeekData(anchor);
  const { routines, reload: reloadRoutines } = useRoutines();
  const { start, busy } = useStartRoutine();
  useIonViewWillEnter(reloadRoutines);

  // La tarjeta de hoy mira siempre esta semana, aunque la gráfica se mueva a otra.
  const [thisWeek, setThisWeek] = useState<typeof week>(null);
  useEffect(() => {
    if (!anchor && week) setThisWeek(week);
  }, [anchor, week]);
  const pick = pickToday(thisWeek, routines);
  const list = recentRoutines(routines ?? []);

  function freeWorkout(title?: string) {
    if (live) {
      toast.info('Ya tienes un entreno en curso', 'Termínalo o descártalo antes de empezar otro.');
    } else {
      startLive(emptyWorkout(title));
    }
    history.push('/tabs/today/entreno');
  }

  function startPick() {
    if (!pick) return;
    if (pick.routine) void start(pick.routine);
    else if (pick.kind === 'planned' && pick.session.kind === 'STRENGTH') freeWorkout(pick.session.title);
    else open('activity');
  }

  const heroTitle = pick ? (pick.kind === 'planned' ? pick.session.title : pick.routine.name) : null;
  const heroRoutine = pick?.routine ?? null;

  return (
    <IonPage>
      <IonContent>
        <IonRefresher
          slot="fixed"
          onIonRefresh={async (e) => {
            reload();
            reloadRoutines();
            e.detail.complete();
          }}
        >
          <IonRefresherContent />
        </IonRefresher>
        <div className="rk-screen training">
          <LargeTitle>Entrenos</LargeTitle>

          {live ? (
            <Link to="/tabs/today/entreno" className="tr-hero tr-hero--live">
              <span className="tr-hero__kicker">En curso</span>
              <span className="tr-hero__title">{live.name}</span>
              <span className="tr-hero__sub">Toca para volver al entreno</span>
            </Link>
          ) : pick && heroTitle ? (
            <section className="tr-hero" aria-labelledby="tr-hoy">
              <span className="tr-hero__kicker">{pick.kind === 'planned' ? 'Hoy toca' : 'Te toca'}</span>
              <h2 id="tr-hoy" className="tr-hero__title">
                {heroTitle}
              </h2>
              <span className="tr-hero__sub">
                {[heroRoutine ? routineSummary(heroRoutine) : null, heroRoutine ? lastDoneLabel(heroRoutine.lastDoneAt) : null]
                  .filter(Boolean)
                  .join(' · ') || 'Sin rutina: añade los ejercicios sobre la marcha'}
              </span>
              {heroRoutine ? <Muscles r={heroRoutine} /> : null}
              {heroRoutine && heroRoutine.kind === 'STRENGTH' && heroRoutine.exercises.length ? (
                <ol className="tr-hero__list">
                  {heroRoutine.exercises.slice(0, 3).map((e, n) => (
                    <li key={`${e.exerciseId}-${n}`}>
                      <span>{e.name}</span>
                      <span>
                        {e.sets} × {e.reps}
                        {e.weightKg ? ` · ${String(e.weightKg).replace('.', ',')} kg` : ''}
                      </span>
                    </li>
                  ))}
                  {heroRoutine.exercises.length > 3 ? <li className="tr-hero__more">y {heroRoutine.exercises.length - 3} más</li> : null}
                </ol>
              ) : null}
              <button type="button" className="rk-btn tr-hero__go" disabled={busy} onClick={startPick}>
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                  <path d={PLAY} fill="currentColor" />
                </svg>
                Empezar {heroTitle}
              </button>
            </section>
          ) : null}

          <section aria-label="Atajos" className="tr-quick">
            <button type="button" className="tr-tile" onClick={() => freeWorkout()}>
              <span className="tr-tile__icon is-green" aria-hidden="true">
                <Icon d={PATHS.plus} size={22} stroke={2.6} />
              </span>
              <span className="tr-tile__title">Entreno libre</span>
              <span className="tr-tile__sub">Empieza y elige sobre la marcha</span>
            </button>
            <button type="button" className="tr-tile" onClick={() => open('activity')}>
              <span className="tr-tile__icon is-purple" aria-hidden="true">
                <Icon d="M5 12l4 4 10-10" size={22} stroke={2.4} />
              </span>
              <span className="tr-tile__title">Apuntar hecho</span>
              <span className="tr-tile__sub">Un entreno que ya terminaste</span>
            </button>
          </section>

          {week ? <WeekTrainingChart week={week} onChange={setAnchor} /> : <SkeletonList rows={4} />}

          <section aria-labelledby="tr-rutinas" className="rk-section">
            <SectionHeader
              id="tr-rutinas"
              action={
                <Link to="/tabs/entrenos/rutinas" className="rk-textbtn">
                  {routines && routines.length > list.length ? `Ver las ${routines.length}` : 'Ver y crear'}
                </Link>
              }
            >
              Rutinas
            </SectionHeader>
            {routines === null ? (
              <SkeletonList rows={3} />
            ) : list.length ? (
              <div className="rk-list">
                {list.map((r) => (
                  <div key={r.id} className="rk-row tr-routine">
                    <Link to={`/tabs/entrenos/rutinas/${r.id}`} className="tr-routine__link">
                      <span className="rk-row__main">
                        <span className="rk-row__title">{r.name}</span>
                        <span className="rk-row__sub">{[lastDoneLabel(r.lastDoneAt, new Date(), true), routineSummary(r)].filter(Boolean).join(' · ')}</span>
                      </span>
                    </Link>
                    <button type="button" className="tr-play" disabled={busy} aria-label={`Empezar «${r.name}»`} onClick={() => void start(r)}>
                      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                        <path d={PLAY} fill="currentColor" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <Link to="/tabs/entrenos/rutinas/nueva" className="rk-list rk-row">
                <span className="rk-row__main">
                  <span className="rk-row__title">Crea tu primera rutina</span>
                  <span className="rk-row__sub">O empieza con una plantilla de HYROX o híbrida</span>
                </span>
                <Chevron />
              </Link>
            )}
          </section>

          <section aria-labelledby="tr-mas" className="rk-section">
            <SectionHeader id="tr-mas">Planificar y rendimiento</SectionHeader>
            <div className="rk-list food-hub">
              {MORE.map((p) => (
                <Link key={p.to} to={p.to} className="rk-row">
                  <span className="food-hub__icon" aria-hidden="true">
                    <Icon d={p.icon} size={20} />
                  </span>
                  <span className="rk-row__main">
                    <span className="rk-row__title">{p.title}</span>
                    <span className="rk-row__sub">{p.sub}</span>
                  </span>
                  <Chevron />
                </Link>
              ))}
            </div>
          </section>
        </div>
      </IonContent>
    </IonPage>
  );
}
