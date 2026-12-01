import { useEffect, useState } from 'react';
import { IonContent, IonPage, useIonAlert } from '@ionic/react';
import { ErrorState, SkeletonList } from '@/components/ux';
import type { ActivitySession } from '../api';
import { useBrioStore } from '../brio.store';
import { formatDuration, formatKcal, formatNumber, longDate, timeIn } from '../format';
import { BackLink, LargeTitle, NavRow, SectionHeader } from '../ui/kit';
import { ActivityIcon } from '../ui/activity-icons';
import { perfApi, type DuplicateGroup } from './perf.api';
import { Empty } from './ui';
import '../progress/progress.css';
import './performance.css';

const SOURCE: Record<string, string> = {
  MANUAL: 'A mano',
  GARMIN: 'Garmin',
  HEALTHKIT: 'Reloj / Salud',
  GOOGLE_FIT: 'Google Fit',
  STRAVA: 'Strava',
  HEVY: 'Hevy',
};

function detail(s: ActivitySession): string {
  const parts = [formatDuration(s.durationSec)];
  if (s.distanceM) parts.push(`${formatNumber(s.distanceM / 1000, 1)} km`);
  const working = (s.sets ?? []).filter((x) => !x.isWarmup).length;
  parts.push(working ? `${working} series` : 'sin series');
  if (s.avgHeartRate) parts.push(`${s.avgHeartRate} ppm`);
  parts.push(`${formatKcal(s.kcalBurned)} kcal`);
  return parts.join(' · ');
}

/**
 * Entrenos que parecen el mismo (p. ej. lo apuntas y además lo graba el
 * reloj). Por cada grupo se elige cuál conservar; el otro se borra y el que
 * se queda recoge lo que le falte (pulsaciones, distancia…).
 */
export default function DuplicatesPage() {
  const [confirm] = useIonAlert();
  const timezone = useBrioStore((s) => s.profile?.timezone) ?? 'Europe/Madrid';
  const refreshDay = useBrioStore((s) => s.refreshDay);
  const [groups, setGroups] = useState<DuplicateGroup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [keep, setKeep] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const key = (g: DuplicateGroup) => g.sessions.map((s) => s.id).join('+');

  function load() {
    setFailed(false);
    perfApi
      .duplicates()
      .then((r) => {
        setGroups(r.groups);
        setKeep(Object.fromEntries(r.groups.map((g) => [key(g), g.keepId])));
      })
      .catch(() => setFailed(true));
  }

  useEffect(load, []);

  function merge(g: DuplicateGroup) {
    const keepId = keep[key(g)] ?? g.keepId;
    const removeIds = g.sessions.filter((s) => s.id !== keepId).map((s) => s.id);
    void confirm({
      header: removeIds.length === 1 ? '¿Quitar el otro entreno?' : `¿Quitar los otros ${removeIds.length} entrenos?`,
      message: 'Te quedas con el que has marcado, que recoge los datos que le falten. No se puede deshacer.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Quitar',
          role: 'destructive',
          handler: () => {
            setBusy(key(g));
            perfApi
              .mergeDuplicates(keepId, removeIds)
              .then(() => {
                setGroups((cur) => (cur ?? []).filter((x) => key(x) !== key(g)));
                void refreshDay();
              })
              .catch(() => {
                void confirm({ header: 'No se pudo', message: 'Inténtalo de nuevo en un momento.', buttons: ['OK'] });
              })
              .finally(() => setBusy(null));
          },
        },
      ],
    });
  }

  return (
    <IonPage>
      <IonContent>
        <div className="rk-screen perf">
          <NavRow back={<BackLink label="Entrenos" fallback="/tabs/entrenos/rendimiento/entrenos" />} />
          <LargeTitle sub="Elige cuál conservar en cada grupo">Posibles repetidos</LargeTitle>

          {failed ? (
            <div className="rk-card">
              <ErrorState message="No se pudieron revisar los entrenos." onRetry={load} />
            </div>
          ) : groups === null ? (
            <SkeletonList rows={3} />
          ) : !groups.length ? (
            <Empty>No hay entrenos repetidos. Todo en orden.</Empty>
          ) : (
            groups.map((g) => {
              const chosen = keep[key(g)] ?? g.keepId;
              return (
                <section key={key(g)} className="rk-section">
                  <SectionHeader>{longDate(g.sessions[0].loggedOn)}</SectionHeader>
                  <div className="progress__list">
                    {g.sessions.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className="progress__link dup__option"
                        aria-pressed={chosen === s.id}
                        onClick={() => setKeep((k) => ({ ...k, [key(g)]: s.id }))}
                      >
                        <ActivityIcon code={s.activityTypeCode} kind={s.kind} name={s.activityTypeName} tone="soft" size={34} />
                        <span className="rk-row__main">
                          <span className="rk-row__title">
                            {s.activityTypeName} · {timeIn(s.startedAt, timezone)}
                          </span>
                          <span className="rk-row__sub perf__wrap">
                            {SOURCE[s.source] ?? s.source} · {detail(s)}
                          </span>
                        </span>
                        <span className={`dup__radio${chosen === s.id ? ' dup__radio--on' : ''}`} aria-hidden>
                          {chosen === s.id ? 'Me quedo' : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                  <button type="button" className="rk-tilebtn workout__add-ex" disabled={busy === key(g)} onClick={() => merge(g)}>
                    {busy === key(g) ? 'Quitando…' : 'Quitar los demás'}
                  </button>
                </section>
              );
            })
          )}
        </div>
      </IonContent>
    </IonPage>
  );
}
