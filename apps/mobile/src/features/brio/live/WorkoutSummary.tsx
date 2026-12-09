import { useEffect, useMemo, useState } from 'react';
import { IonContent, IonPage } from '@ionic/react';
import { formatKcal, formatNumber } from '../format';
import { tapSuccess } from '../haptics';
import { MUSCLE_NAME } from '../performance/labels';
import { MuscleMap } from '../performance/MuscleMap';
import { SectionHeader } from '../ui/kit';
import type { MuscleLoad, RecordHit } from './records';
import './summary.css';

export interface WorkoutSummaryData {
  name: string;
  minutes: number;
  sets: number;
  volumeKg: number;
  kcal: number | null;
  records: RecordHit[];
  load: MuscleLoad;
}

const kg = (n: number) => `${formatNumber(n, n % 1 ? 1 : 0)} kg`;

function recordText(r: RecordHit): { title: string; detail: string } {
  switch (r.kind) {
    case 'weight':
      return {
        title: `${kg(r.value)} × ${r.reps}`,
        detail: `Peso máximo · antes ${kg(r.previous)}`,
      };
    case 'assist':
      return {
        title: `${r.weightKg > 0 ? `${kg(r.weightKg)} de ayuda` : 'Sin ayuda'} × ${r.reps}`,
        detail: `Menos ayuda · antes ${kg(r.previous)}`,
      };
    case 'e1rm':
      return {
        title: `${kg(r.weightKg)} × ${r.reps}`,
        detail: `Mejor 1RM estimado: ${kg(r.value)} · antes ${kg(r.previous)}`,
      };
    default:
      return {
        title: `${r.reps} repeticiones`,
        detail: `Más repeticiones · antes ${r.previous}`,
      };
  }
}

/** Piezas de confeti: posiciones y retrasos fijos para que no cambien al repintar. */
const CONFETTI = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: ((i * 53) % 90) / 100,
  dur: 1.8 + ((i * 29) % 12) / 10,
  hue: [14, 38, 160, 210, 330][i % 5],
  rot: (i * 47) % 360,
}));

function Confetti() {
  return (
    <div className="wsum__confetti" aria-hidden="true">
      {CONFETTI.map((c, i) => (
        <span
          key={i}
          style={{
            left: `${c.left}%`,
            animationDelay: `${c.delay}s`,
            animationDuration: `${c.dur}s`,
            background: `hsl(${c.hue} 85% 58%)`,
            rotate: `${c.rot}deg`,
          }}
        />
      ))}
    </div>
  );
}

/** Pantalla al terminar un entreno: récords con celebración, cifras y músculos trabajados. */
export function WorkoutSummary({ data, onClose }: { data: WorkoutSummaryData; onClose: () => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const hasRecords = data.records.length > 0;
  const { values, ranking } = data.load;
  const sets = useMemo(() => Object.fromEntries(ranking.map((r) => [r.muscle, r.sets])), [ranking]);

  useEffect(() => {
    if (hasRecords) void tapSuccess();
  }, [hasRecords]);

  return (
    <IonPage>
      <IonContent>
        <div className="rk-screen wsum">
          {hasRecords ? <Confetti /> : null}
          <header className="wsum__head">
            <span className="wsum__emoji" aria-hidden="true">
              {hasRecords ? '🏆' : '💪'}
            </span>
            <h1 className="wsum__title">
              {hasRecords ? (data.records.length === 1 ? '¡Nueva marca personal!' : `¡${data.records.length} marcas personales!`) : 'Entreno terminado'}
            </h1>
            <p className="wsum__sub">{data.name}</p>
          </header>

          <div className="wsum__stats">
            <div>
              <strong>{data.minutes}</strong>
              <span>min</span>
            </div>
            <div>
              <strong>{data.sets}</strong>
              <span>series</span>
            </div>
            <div>
              <strong>{formatNumber(data.volumeKg, 0)}</strong>
              <span>kg movidos</span>
            </div>
            {data.kcal !== null ? (
              <div>
                <strong>{formatKcal(data.kcal)}</strong>
                <span>kcal</span>
              </div>
            ) : null}
          </div>

          {hasRecords ? (
            <section className="rk-section" aria-labelledby="records">
              <SectionHeader id="records">Récords de hoy</SectionHeader>
              <ul className="rk-list wsum__records">
                {data.records.map((r) => {
                  const t = recordText(r);
                  return (
                    <li key={r.exerciseId} className="rk-row wsum__record">
                      <span className="wsum__medal" aria-hidden="true">
                        🥇
                      </span>
                      <span className="rk-row__main">
                        <span className="rk-row__title">{r.name}</span>
                        <span className="rk-row__sub">{t.detail}</span>
                      </span>
                      <strong className="wsum__record-v">{t.title}</strong>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {ranking.length ? (
            <section className="rk-section" aria-labelledby="musculos">
              <SectionHeader id="musculos">Músculos trabajados</SectionHeader>
              <div className="rk-card">
                <MuscleMap
                  values={values}
                  describe={(m) => `${formatNumber(sets[m] ?? 0, 1)} series`}
                  selected={selected}
                  onSelect={(m) => setSelected((cur) => (cur === m ? null : m))}
                />
              </div>
              <ul className="wsum__muscles" aria-label="Series por músculo">
                {ranking.slice(0, 8).map((r) => (
                  <li key={r.muscle} className={selected === r.muscle ? 'is-on' : ''}>
                    <span>{MUSCLE_NAME[r.muscle] ?? r.muscle}</span>
                    <strong>{formatNumber(r.sets, 1)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <button type="button" className="rk-btn wsum__done" onClick={onClose}>
            Listo
          </button>
        </div>
      </IonContent>
    </IonPage>
  );
}
