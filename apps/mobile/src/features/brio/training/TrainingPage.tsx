import { IonContent, IonPage, IonRefresher, IonRefresherContent, useIonViewWillEnter } from '@ionic/react';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useRegisterStore } from '../register.store';
import { useBrioStore } from '../brio.store';
import { usePlanWeekData } from '../plan/plan.api';
import { WeekTrainingChart } from './WeekTrainingChart';
import { Chevron, Icon, LargeTitle, SectionHeader } from '../ui/kit';
import { PATHS } from '../ui/paths';
import { SkeletonList } from '@/components/ux';
import '../plan/plan.css';
import './training.css';

/** Accesos a cada análisis de Rendimiento (antes, dentro de Progreso). */
const PERFORMANCE = [
  { to: '', title: 'Resumen de rendimiento', sub: 'Índices, recomendaciones y tendencias', icon: 'M4 16l5-6 4 4 7-9' },
  { to: 'fuerza', title: 'Fuerza', sub: '1RM estimado, marcas y estancamientos', icon: PATHS.strength },
  { to: 'musculos', title: 'Músculos', sub: 'Carga por grupo muscular', icon: 'M7 4c-2 3-2 6 0 8 2 2 2 5 0 8M17 4c2 3 2 6 0 8-2 2-2 5 0 8M9 8h6M9 16h6' },
  { to: 'cardio', title: 'Cardio', sub: 'Zonas, eficiencia y predicción de marcas', icon: PATHS.run },
  { to: 'carga', title: 'Carga y descanso', sub: 'Carga reciente frente a la habitual', icon: 'M7 7h10M7 17h10M4 12h16' },
  { to: 'ejercicios', title: 'Ejercicios', sub: 'Cómo se hace cada uno y tu evolución', icon: PATHS.book },
  { to: 'entrenos', title: 'Historial', sub: 'Todos tus entrenos: ver, editar o borrar', icon: 'M5 6h14M5 12h14M5 18h9' },
] as const;

/**
 * Pestaña Entrenos (TASK-428): lo que toca esta semana, empezar o apuntar un
 * entreno, las rutinas y el rendimiento, juntos en un sitio. Antes estaban
 * repartidos entre Hoy (plan), Ajustes (rutinas) y Progreso (rendimiento).
 */
export default function TrainingPage() {
  const open = useRegisterStore((s) => s.open);
  const [anchor, setAnchor] = useState<string | undefined>();
  const { data: week, reload } = usePlanWeekData(anchor);
  // Al entrar, la semana se pide de nuevo: así cuenta lo mismo que Hoy (lo
  // importado de Garmin o Salud, lo apuntado con el coach…).
  useIonViewWillEnter(reload);

  return (
    <IonPage>
      <IonContent>
        <IonRefresher
          slot="fixed"
          onIonRefresh={async (e) => {
            // Refresca Hoy y Comida a la vez (y, con ellas, esta semana).
            const brio = useBrioStore.getState();
            if (brio.profile) await brio.sync();
            else reload();
            e.detail.complete();
          }}
        >
          <IonRefresherContent />
        </IonRefresher>
        <div className="rk-screen training">
          <LargeTitle>Entrenos</LargeTitle>

          {week ? <WeekTrainingChart week={week} onChange={setAnchor} /> : <SkeletonList rows={4} />}

          <section aria-label="Acciones" className="tr-actions">
            <div className="tr-actions__main">
              <button type="button" className="tr-big tr-big--tint" onClick={() => open('activity', undefined, { day: week?.today ?? null })}>
                <span className="tr-big__icon" aria-hidden="true">
                  <Icon d={PATHS.plus} size={30} stroke={2.6} />
                </span>
                <span className="tr-big__title">Registrar entreno</span>
                <span className="tr-big__sub">Apunta o empieza ya</span>
              </button>
              <Link to="/tabs/entrenos/rutinas" className="tr-big tr-big--strength">
                <span className="tr-big__icon" aria-hidden="true">
                  <Icon d={PATHS.strength} size={30} stroke={2.4} />
                </span>
                <span className="tr-big__title">Mis rutinas</span>
                <span className="tr-big__sub">Elige y empieza</span>
              </Link>
            </div>
            <div className="tr-actions__more">
              <Link to="/tabs/entrenos/plan" className="tr-small">
                <span className="tr-small__icon" aria-hidden="true">
                  <Icon d={PATHS.copy} size={20} />
                </span>
                <span className="tr-small__text">
                  <span className="tr-small__title">Planificar</span>
                  <span className="tr-small__sub">La semana</span>
                </span>
              </Link>
              <Link to="/tabs/entrenos/semana-tipo" className="tr-small">
                <span className="tr-small__icon" aria-hidden="true">
                  <Icon d="M7 3v3M17 3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 13h3M13 13h3M8 17h3" size={20} />
                </span>
                <span className="tr-small__text">
                  <span className="tr-small__title">Semana tipo</span>
                  <span className="tr-small__sub">Tus fijos</span>
                </span>
              </Link>
            </div>
          </section>

          <section aria-labelledby="rendimiento" className="rk-section">
            <SectionHeader id="rendimiento">Rendimiento</SectionHeader>
            <div className="rk-list food-hub">
              {PERFORMANCE.map((p) => (
                <Link key={p.to || 'resumen'} to={p.to ? `/tabs/entrenos/rendimiento/${p.to}` : '/tabs/entrenos/rendimiento'} className="rk-row">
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
