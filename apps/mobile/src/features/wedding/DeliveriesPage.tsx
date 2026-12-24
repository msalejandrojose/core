import { useState } from 'react';
import {
  IonButton,
  IonSpinner,
  useIonAlert,
  useIonViewWillEnter,
} from '@ionic/react';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import {
  changeText,
  deadline,
  DELIVERY,
  deliveryPill,
  useDeliveries,
  type Deliveries,
  type Delivery,
  type DeliveryKind,
} from './deliveries';
import { apiMessage, dateTime } from './format';
import { Muted, Pill, Progress, Screen } from './ui';
import { useMyWedding } from './use-my-wedding';

/**
 * Lo que los novios cierran para la finca: invitados, menús, alergias y mesas,
 * cada cosa con su plazo. Entregar no bloquea nada: lo que cambie después le
 * llega a la finca como cambio.
 */
export default function DeliveriesPage() {
  const wedding = useMyWedding();
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const { data, setData, error, reload } = useDeliveries(weddingId);
  const [busy, setBusy] = useState<DeliveryKind | null>(null);
  const [alert] = useIonAlert();

  useIonViewWillEnter(() => {
    if (weddingId) void reload();
  });

  async function run(
    kind: DeliveryKind,
    call: () => Promise<{ data?: Deliveries; error?: unknown }>,
    ok: string,
    fail: string,
  ) {
    setBusy(kind);
    try {
      const { data: next, error: err } = await call();
      if (err || !next) toast.error(apiMessage(err, fail));
      else {
        setData(next);
        toast.success(ok);
      }
    } catch {
      toast.error(fail);
    } finally {
      setBusy(null);
    }
  }

  const params = (kind: DeliveryKind) => ({
    params: { path: { id: weddingId!, kind } },
  });

  function deliver(d: Delivery) {
    const { title, missing } = DELIVERY[d.kind];
    void alert({
      header: `¿Entregar ${title.toLowerCase()}?`,
      message: `${d.progress.missing ? `Faltan ${missing(d.progress.missing)}. Podéis entregarlo así y completarlo después. ` : ''}Si luego cambia algo, la finca verá qué ha cambiado.`,
      buttons: [
        { text: 'Todavía no', role: 'cancel' },
        {
          text: 'Entregar',
          handler: () =>
            void run(
              d.kind,
              () =>
                apiClient.POST('/weddings/{id}/deliveries/{kind}', {
                  ...params(d.kind),
                }),
              `${title}: entregado a la finca`,
              'No se pudo entregar',
            ),
        },
      ],
    });
  }

  function reopen(d: Delivery) {
    void alert({
      header: `¿Reabrir ${DELIVERY[d.kind].title.toLowerCase()}?`,
      message:
        'La finca lo verá como reabierto, con lo que haya cambiado, hasta que lo volváis a entregar. Para cambiar algo no hace falta reabrir.',
      buttons: [
        { text: 'Dejarlo entregado', role: 'cancel' },
        {
          text: 'Reabrir',
          handler: () =>
            void run(
              d.kind,
              () =>
                apiClient.DELETE('/weddings/{id}/deliveries/{kind}', {
                  ...params(d.kind),
                }),
              'Reabierto',
              'No se pudo reabrir',
            ),
        },
      ],
    });
  }

  function confirmAutoMenus() {
    void alert({
      header: '¿Repartir los menús?',
      message:
        'Ponemos el menú que toca por edad, y el vegetariano o vegano a quien lo haya indicado, solo a quien aún no tiene. Luego podéis cambiar el de cualquiera.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Repartir', handler: () => void autoMenus() },
      ],
    });
  }

  async function autoMenus() {
    if (!weddingId) return;
    setBusy('MENUS');
    try {
      const { data: res, error: err } = await apiClient.POST(
        '/weddings/{id}/menus/auto-assign',
        { params: { path: { id: weddingId } } },
      );
      if (err || !res)
        toast.warning(apiMessage(err, 'No se pudieron repartir los menús'));
      else {
        toast.success(
          res.assigned === 1
            ? 'Menú puesto a 1 persona'
            : `Menú puesto a ${res.assigned} personas`,
        );
        await reload();
      }
    } catch {
      toast.error('No se pudieron repartir los menús');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen
      title="Entregas a la finca"
      back="/tabs/home"
      onRefresh={weddingId ? reload : undefined}
    >
      {wedding.status === 'none' ? (
        <EmptyState title="No tenéis una boda asociada" />
      ) : wedding.status === 'error' || error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : !data ? (
        <SkeletonList rows={4} />
      ) : (
        <>
          <Muted>
            Cuatro cosas que {data.venueName ?? 'la finca'} necesita saber antes
            de la boda. Entregadlas cuando las tengáis; después también podéis
            cambiarlas.
          </Muted>
          {data.items.map((d) => (
            <DeliveryCard
              key={d.kind}
              d={d}
              canDeliver={data.canDeliver}
              busy={busy === d.kind}
              onDeliver={() => deliver(d)}
              onReopen={() => reopen(d)}
              onAutoMenus={confirmAutoMenus}
            />
          ))}
        </>
      )}
    </Screen>
  );
}

/** Con más cambios que estos, se pliegan. */
const SHORT = 3;

function DeliveryCard({
  d,
  canDeliver,
  busy,
  onDeliver,
  onReopen,
  onAutoMenus,
}: {
  d: Delivery;
  canDeliver: boolean;
  busy: boolean;
  onDeliver: () => void;
  onReopen: () => void;
  onAutoMenus: () => void;
}) {
  const meta = DELIVERY[d.kind];
  const pill = deliveryPill(d);
  const [all, setAll] = useState(false);
  const { done, total, missing } = d.progress;
  // Sin un solo menú o mesa no hay nada que entregar.
  const nothing =
    total === 0 || ((d.kind === 'MENUS' || d.kind === 'TABLES') && done === 0);
  return (
    <section
      className="bodas-card"
      aria-labelledby={`entrega-${d.kind}`}
      style={{ display: 'grid', gap: 10 }}
    >
      <div style={{ display: 'flex', alignItems: 'start', gap: 8 }}>
        <div style={{ flex: 1, display: 'grid', gap: 2 }}>
          <h3
            id={`entrega-${d.kind}`}
            style={{ margin: 0, fontSize: 'var(--fs-lg)', fontWeight: 800 }}
          >
            {meta.title}
          </h3>
          <Muted>{meta.what}</Muted>
        </div>
        <Pill tone={pill.tone}>{pill.label}</Pill>
      </div>

      {total > 0 && (
        <Progress
          value={done / total}
          label={`${meta.title}: ${meta.progress(done, total)}`}
        />
      )}
      <div style={{ display: 'grid', gap: 2, fontSize: 'var(--fs-sm)' }}>
        <span>
          {total ? meta.progress(done, total) : 'Aún no hay invitados'}
        </span>
        {d.deliveredAt ? (
          <Muted>
            Entregado el {dateTime(d.deliveredAt)}
            {d.deliveredBy ? ` por ${d.deliveredBy}` : ''}
          </Muted>
        ) : (
          <span style={{ fontWeight: d.status === 'LATE' ? 700 : 400 }}>
            {deadline(d)}
          </span>
        )}
      </div>

      {d.changes.length > 0 && (
        <div style={{ display: 'grid', gap: 6 }}>
          <Muted>
            {d.changes.length === 1
              ? 'Un cambio que la finca aún no ha revisado:'
              : `${d.changes.length} cambios que la finca aún no ha revisado:`}
          </Muted>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>
            {(all ? d.changes : d.changes.slice(0, SHORT)).map((c, i) => (
              <li key={i} style={{ fontSize: 'var(--fs-sm)' }}>
                <strong>{c.label}</strong>
                {c.group && c.group !== c.label ? ` · ${c.group}` : ''}
                <br />
                {changeText(c)}
              </li>
            ))}
          </ul>
          {d.changes.length > SHORT && (
            <IonButton
              fill="clear"
              aria-expanded={all}
              style={{ justifySelf: 'start' }}
              onClick={() => setAll(!all)}
            >
              {all ? 'Ver menos' : `Ver los ${d.changes.length}`}
            </IonButton>
          )}
        </div>
      )}

      {canDeliver && !d.deliveredAt && nothing && (
        <Muted>
          {total === 0 ? 'Primero añadid a los invitados.' : meta.first}
        </Muted>
      )}

      <div className="bodas-actions">
        {canDeliver && !d.deliveredAt && (
          <IonButton
            size="default"
            disabled={busy || nothing}
            onClick={onDeliver}
            aria-label={`Entregar ${meta.title.toLowerCase()}`}
          >
            {busy ? <IonSpinner name="crescent" /> : 'Entregar'}
          </IonButton>
        )}
        {canDeliver && d.kind === 'MENUS' && missing > 0 && (
          <IonButton fill="outline" disabled={busy} onClick={onAutoMenus}>
            Repartir menús
          </IonButton>
        )}
        <IonButton
          fill="clear"
          routerLink={missing > 0 ? meta.link.missing : meta.link.to}
        >
          {missing > 0 ? meta.link.who : meta.link.label}
        </IonButton>
        {canDeliver && d.deliveredAt && (
          <IonButton
            fill="clear"
            color="medium"
            disabled={busy}
            onClick={onReopen}
            aria-label={`Reabrir ${meta.title.toLowerCase()}`}
          >
            Reabrir
          </IonButton>
        )}
      </div>
    </section>
  );
}
