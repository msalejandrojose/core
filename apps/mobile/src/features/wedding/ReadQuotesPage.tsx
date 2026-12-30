import { useState } from 'react';
import { IonButton, useIonRouter } from '@ionic/react';
import { useParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage, euros } from './format';
import { useMoney } from './money';
import {
  detailsTotal,
  readNow,
  useReadings,
  type Reading,
} from './quotes-read';
import { Muted, Pill, Screen, type Tone } from './ui';
import { UploadButton } from './UploadQuotes';
import { useWeddingId } from './use-my-wedding';

const STATE: Record<Reading['status'], { label: string; tone: Tone }> = {
  QUEUED: { label: 'En cola', tone: 'neutral' },
  READING: { label: 'Leyendo…', tone: 'blue' },
  READ: { label: 'Leído', tone: 'green' },
  FAILED: { label: 'No se lee', tone: 'amber' },
};
const PROBLEM: Record<NonNullable<Reading['problem']>, string> = {
  UNREADABLE: 'Está borroso. Haced otra foto o apuntadlo a mano.',
  NOT_A_QUOTE: 'No parece un presupuesto.',
  ERROR: 'No hemos podido leerlo. Probad otra vez o apuntadlo a mano.',
};

/** Los presupuestos subidos a un gasto, mientras se leen. */
export function ReadQuotesPage() {
  const { id } = useParams<{ id: string }>();
  const { data: money } = useMoney(useWeddingId());
  const { data, error, reload, waiting } = useReadings(id, true);
  const router = useIonRouter();
  const back = `/tabs/pagos/gasto/${id}`;
  const item = money?.budget.items.find((i) => i.id === id);
  const ready = data?.filter((r) => r.status === 'READ') ?? [];

  return (
    <Screen
      title="Leer presupuestos"
      back={back}
      onRefresh={reload}
      footer={
        ready.length > 0 ? (
          <div className="bodas-money-foot">
            {waiting && (
              <span>
                Los demás se están leyendo. Podéis salir: os avisamos.
              </span>
            )}
            <IonButton
              expand="block"
              onClick={() => router.push(`${back}/leer/${ready[0].id}`)}
            >
              Revisar lo leído
            </IonButton>
          </div>
        ) : waiting ? (
          <span>Podéis salir. Os avisamos cuando estén.</span>
        ) : undefined
      }
    >
      {item && <Muted>{item.name}</Muted>}
      {!data ? (
        error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : (
          <SkeletonList rows={3} />
        )
      ) : (
        <>
          {data.length ? (
            <section
              className="bodas-card bodas-readings"
              aria-live="polite"
              aria-label="Presupuestos subidos"
            >
              {data.map((r) => (
                <Row key={r.id} r={r} base={back} reload={reload} />
              ))}
            </section>
          ) : (
            <EmptyState
              title="No queda ninguno por revisar"
              actionLabel="Ver las opciones"
              onAction={() => router.push(back, 'back', 'pop')}
            />
          )}
          {money?.canRead && (
            <UploadButton
              itemId={id}
              fill="outline"
              onDone={() => void reload()}
            >
              Subir otro
            </UploadButton>
          )}
        </>
      )}
    </Screen>
  );
}

function Row({
  r,
  base,
  reload,
}: {
  r: Reading;
  base: string;
  reload: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const total = r.details && detailsTotal(r.details);
  const note =
    r.status === 'READ'
      ? [r.details?.name, total !== null && euros(total)]
          .filter(Boolean)
          .join(', ')
      : r.problem
        ? PROBLEM[r.problem]
        : '';

  async function run(send: () => Promise<{ error?: unknown }>) {
    setBusy(true);
    try {
      const { error } = await send();
      if (error) toast.warning(apiMessage(error, 'No se pudo hacer'));
    } catch {
      toast.warning('Sin conexión. Probad otra vez.');
    }
    await reload();
    setBusy(false);
  }

  return (
    <div className="bodas-reading">
      <span>
        <strong>{r.fileName}</strong>
        {note && <Muted>{note}</Muted>}
      </span>
      <Pill tone={STATE[r.status].tone}>{STATE[r.status].label}</Pill>
      {r.status === 'READ' && (
        <div className="bodas-actions">
          <IonButton
            size="small"
            fill="outline"
            routerLink={`${base}/leer/${r.id}`}
            aria-label={`Revisar ${r.fileName}`}
          >
            Revisar
          </IonButton>
        </div>
      )}
      {r.status === 'FAILED' && (
        <div className="bodas-actions">
          {r.problem === 'ERROR' && (
            <IonButton
              size="small"
              fill="outline"
              disabled={busy}
              onClick={() => void run(() => readNow(r.id))}
            >
              Probar otra vez
            </IonButton>
          )}
          <IonButton
            size="small"
            fill="clear"
            disabled={busy}
            aria-label={`Quitar ${r.fileName}`}
            onClick={() =>
              void run(() =>
                apiClient.DELETE('/wedding-quote-readings/{readingId}', {
                  params: { path: { readingId: r.id } },
                }),
              )
            }
          >
            Quitar
          </IonButton>
        </div>
      )}
    </div>
  );
}
