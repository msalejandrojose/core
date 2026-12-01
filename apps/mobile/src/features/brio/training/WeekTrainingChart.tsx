import { useEffect, useRef, useState } from 'react';
import { useIonViewDidEnter } from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { activityLook } from '../ui/activity-look';
import { Icon } from '../ui/kit';
import { WeekNav } from '../plan/WeekNav';
import { dayLetter, dayNumber } from '../plan/plan-labels';
import type { PlanWeek } from '../plan/plan.api';
import { weekChart } from './week-chart';

const MAX_BLOCKS = 3;

/**
 * Gráfica de la semana en Entrenos: por cada día, un bloque por entreno
 * (relleno = hecho, borde = por hacer, apagado = sin hacer). Arriba, cuántos
 * llevas y cuántos quedan; toca un día para verlo o cambiarlo.
 */
export function WeekTrainingChart({ week, onChange }: { week: PlanWeek; onChange: (day: string | undefined) => void }) {
  const history = useHistory();
  const chart = weekChart(week);
  // Se vuelve a construir al entrar en la pantalla y al cambiar de semana.
  const [run, setRun] = useState(0);
  const lastBuild = useRef(0);
  useEffect(() => {
    lastBuild.current = Date.now();
  }, []);
  useIonViewDidEnter(() => {
    if (Date.now() - lastBuild.current < 1500) return;
    lastBuild.current = Date.now();
    setRun((r) => r + 1);
  });
  // Orden de construcción: primero la fila de abajo de izquierda a derecha, luego la siguiente…
  const order = new Map<string, number>();
  let n = 0;
  for (let level = 0; level < MAX_BLOCKS; level += 1)
    chart.columns.forEach((c, ci) => {
      if (c.blocks[level]) order.set(`${ci}-${level}`, n++);
    });
  return (
    <section aria-label="Entrenos de la semana" className="wchart">
      <WeekNav from={week.from} to={week.to} today={week.today} isoWeek={week.isoWeek} onChange={onChange} />
      <div className="wchart__card">
        <div className="wchart__totals">
          <span className="wchart__big">{chart.done}</span>
          <span className="wchart__label">{chart.done === 1 ? 'hecho' : 'hechos'}</span>
          <span className="wchart__sep" aria-hidden="true" />
          <span className="wchart__big">{chart.todo}</span>
          <span className="wchart__label">{chart.todo === 1 ? 'por hacer' : 'por hacer'}</span>
          {chart.missed ? <span className="wchart__missed">· {chart.missed} sin hacer</span> : null}
        </div>
        <div className="wchart__days" key={`${week.from}-${run}`}>
          {chart.columns.map((c, ci) => {
            const isToday = c.day === week.today;
            const total = c.blocks.length;
            return (
              <button
                key={c.day}
                type="button"
                className={`wchart__day${isToday ? ' is-today' : ''}`}
                aria-label={`${dayLetter(c.day)} ${dayNumber(c.day)}: ${c.done} hechos, ${c.todo} por hacer${c.missed ? `, ${c.missed} sin hacer` : ''}`}
                onClick={() => history.push(`/tabs/entrenos/plan/sesion/${c.day}`)}
              >
                <span className="wchart__stack">
                  {c.blocks.slice(0, MAX_BLOCKS).map((b, i) => {
                    const { path, color } = activityLook({ code: b.code, kind: b.kind, name: b.name });
                    return (
                      <span
                        key={i}
                        className={`wchart__block wchart__block--${b.state}${i === Math.min(total, MAX_BLOCKS) - 1 ? ' is-top' : ''}`}
                        style={{ ['--brick' as string]: color, ['--n' as string]: order.get(`${ci}-${i}`) ?? 0 }}
                        title={b.name}
                      >
                        <Icon d={path} size={22} stroke={2.2} />
                      </span>
                    );
                  })}
                  {total > MAX_BLOCKS ? <span className="wchart__more">+{total - MAX_BLOCKS}</span> : null}
                  {!total ? <span className="wchart__empty" /> : null}
                </span>
                <span className="wchart__letter">{dayLetter(c.day)}</span>
                <span className="wchart__num">{dayNumber(c.day)}</span>
              </button>
            );
          })}
        </div>
        <div className="wchart__legend">
          <span>
            <i className="wchart__block wchart__block--done" /> Hecho
          </span>
          <span>
            <i className="wchart__block wchart__block--todo" /> Por hacer
          </span>
          <span>
            <i className="wchart__block wchart__block--missed" /> Sin hacer
          </span>
        </div>
      </div>
    </section>
  );
}
