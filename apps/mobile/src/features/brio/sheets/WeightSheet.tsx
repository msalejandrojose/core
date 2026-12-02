import { useEffect, useState } from 'react';
import { IonModal } from '@ionic/react';
import { isApiError, brioApi } from '../api';
import { formatNumber, formatWeight, todayIn } from '../format';
import { useBrioStore } from '../brio.store';
import { tapSuccess } from '../haptics';
import { FloatingSave, SheetBar } from '../ui/kit';
import { snackbar } from '@/lib/snackbar';
import { toast } from '@/lib/toast';
import { DayPicker } from './DayPicker';
import { dayChipLabel } from './day-pick';
import './sheets.css';

interface WeightSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Peso de hoy (lienzo "Registrar", hoja de peso): parte del último peso y se
 * ajusta de 100 en 100 gramos, que es como se lee una báscula, sin teclado.
 * Opcionalmente también el % de grasa (de una báscula de impedancia), de 0,1 en 0,1.
 */
export function WeightSheet({ isOpen, onClose }: WeightSheetProps) {
  const day = useBrioStore((s) => s.day);
  const profile = useBrioStore((s) => s.profile);
  const loadProfile = useBrioStore((s) => s.loadProfile);
  const refreshDay = useBrioStore((s) => s.refreshDay);
  const last = profile?.currentWeightKg ?? null;
  const [weight, setWeight] = useState(last ?? 75);
  const [saving, setSaving] = useState(false);
  /** % de grasa: null = no se apunta; con valor, se guarda junto al peso. */
  const [fat, setFat] = useState<number | null>(null);
  /** Último % apuntado, para partir de él. */
  const [lastFat, setLastFat] = useState<number | null>(null);
  const today = todayIn(profile?.timezone ?? 'Europe/Madrid');
  /** Día de la pesada: el que estás viendo, o el que elijas. */
  const [on, setOn] = useState(day);

  useEffect(() => {
    if (isOpen) setWeight(last ?? 75);
  }, [isOpen, last]);
  useEffect(() => {
    if (!isOpen) return;
    setFat(null);
    let alive = true;
    brioApi
      .getProgress(365)
      .then((p) => {
        const withFat = p.weights.filter((w) => w.bodyFatPct !== null && w.bodyFatPct !== undefined);
        if (alive) setLastFat(withFat.length ? (withFat[withFat.length - 1].bodyFatPct as number) : null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isOpen]);
  useEffect(() => {
    if (isOpen) setOn(day > today ? today : day);
  }, [isOpen, day, today]);

  const step = (delta: number) =>
    setWeight((w) => Math.min(400, Math.max(25, Math.round((w + delta) * 10) / 10)));

  const stepFat = (delta: number) => setFat((f) => Math.min(75, Math.max(1, Math.round(((f ?? lastFat ?? 20) + delta) * 10) / 10)));

  async function save() {
    setSaving(true);
    try {
      await brioApi.logWeight({ weightKg: weight, measuredOn: on, ...(fat !== null ? { bodyFatPct: fat } : {}) });
      await Promise.all([loadProfile(), refreshDay()]);
      void tapSuccess();
      // Sin "Deshacer": la API no borra pesadas y otra del mismo día la sustituye.
      snackbar.show(
        `Peso guardado · ${formatWeight(weight)}${fat !== null ? ` · ${formatNumber(fat, 1)} % grasa` : ''}${on === today ? '' : ` · ${dayChipLabel(on, today).toLowerCase()}`}`,
        undefined,
        { tone: 'weight', icon: 'scale' },
      );
      onClose();
    } catch (e) {
      toast.error('No se pudo guardar el peso', isApiError(e) ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <IonModal
      isOpen={isOpen}
      onDidDismiss={onClose}
      className="brio-sheet-auto"
      initialBreakpoint={1}
      breakpoints={[0, 1]}
      handle
    >
      <div className="rk-sheet">
        <SheetBar title={on === today ? 'Peso de hoy' : 'Peso'} onCancel={onClose} />
        <div className="weight__day">
          <DayPicker value={on} today={today} onChange={setOn} label="Día de la pesada" />
        </div>
        <div className="weight__card">
          <button type="button" className="weight__step" aria-label="Restar 100 gramos" onClick={() => step(-0.1)}>
            −
          </button>
          <span className="weight__value" aria-live="polite">
            {formatNumber(weight, 1)}
            <span> kg</span>
          </span>
          <button type="button" className="weight__step" aria-label="Sumar 100 gramos" onClick={() => step(0.1)}>
            +
          </button>
        </div>
        {fat === null ? (
          <button type="button" className="weight__fat-add" onClick={() => setFat(lastFat ?? 20)}>
            + Añadir % de grasa
          </button>
        ) : (
          <div className="weight__fat" role="group" aria-label="Porcentaje de grasa">
            <span className="weight__fat-label">% de grasa</span>
            <button type="button" className="weight__step weight__step--small" aria-label="Restar 0,1 por ciento" onClick={() => stepFat(-0.1)}>
              −
            </button>
            <span className="weight__fat-value" aria-live="polite">
              {formatNumber(fat, 1)}
              <span> %</span>
            </span>
            <button type="button" className="weight__step weight__step--small" aria-label="Sumar 0,1 por ciento" onClick={() => stepFat(0.1)}>
              +
            </button>
            <button type="button" className="weight__fat-remove" aria-label="Quitar el porcentaje de grasa" onClick={() => setFat(null)}>
              ✕
            </button>
          </div>
        )}
        <span className="weight__note">
          {last !== null ? `Último registro: ${formatWeight(last)}` : 'Tu primer registro de peso'}
        </span>
        <FloatingSave busy={saving} onClick={() => void save()} />
      </div>
    </IonModal>
  );
}
