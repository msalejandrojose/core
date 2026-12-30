import { useState } from 'react';
import {
  IonButton,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonSegment,
  IonSegmentButton,
  useIonActionSheet,
} from '@ionic/react';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';
import { giveFile } from './share-file';
import { Muted, Pill, Screen, SectionTitle } from './ui';
import { useLoad } from './use-load';
import { useWeddingId } from './use-my-wedding';

type Seating = components['schemas']['SeatingDto'];
type SeatGuest = components['schemas']['SeatGuestDto'];
type Table = components['schemas']['TableDto'];

const fullName = (g: SeatGuest) =>
  [g.firstName, g.lastName].filter(Boolean).join(' ');

/**
 * Plano de mesas en el móvil: tocad a un invitado y elegid su mesa. Las mesas
 * las coloca la organización; aquí se decide quién se sienta dónde.
 */
export default function SeatingPage() {
  const weddingId = useWeddingId();
  const { data, setData, error, reload, loading } = useLoad<Seating>(
    weddingId,
    () =>
      apiClient.GET('/weddings/{id}/seating', {
        params: { path: { id: weddingId! } },
      }),
  );
  const [view, setView] = useState<'free' | 'tables'>('free');
  const [printing, setPrinting] = useState(false);
  const [sheet] = useIonActionSheet();

  const guests = (data?.guests ?? []).filter(
    (g) => g.rsvpStatus !== 'DECLINED',
  );
  const free = guests.filter((g) => !g.tableId);
  const byTable = new Map<string, SeatGuest[]>();
  guests.forEach((g) => {
    if (g.tableId)
      byTable.set(g.tableId, [...(byTable.get(g.tableId) ?? []), g]);
  });
  const tables = [...(data?.tables ?? [])].sort(
    (a, b) =>
      Number(b.isHeadTable) - Number(a.isHeadTable) ||
      (a.number ?? 999) - (b.number ?? 999),
  );
  const tableName = (t: Table) =>
    t.isHeadTable ? `${t.name} (presidencial)` : t.name;

  async function seat(g: SeatGuest, tableId: string | null) {
    if (!weddingId) return;
    const { data: next, error: err } = await apiClient.PUT(
      '/weddings/{id}/seating',
      {
        params: { path: { id: weddingId } },
        body: { assignments: [{ guestId: g.id, tableId }] },
      },
    );
    if (err || !next) toast.warning(apiMessage(err, 'No se pudo mover'));
    else setData(next);
  }

  function pick(g: SeatGuest) {
    if (!data?.canEdit) return;
    void sheet({
      header: `¿Dónde se sienta ${fullName(g)}?`,
      buttons: [
        ...tables.map((t) => {
          const n = byTable.get(t.id)?.length ?? 0;
          const full = n >= t.seats && g.tableId !== t.id;
          return {
            text: `${tableName(t)} · ${n}/${t.seats}${full ? ' (llena)' : ''}`,
            disabled: full,
            handler: () => void seat(g, t.id),
          };
        }),
        ...(g.tableId
          ? [
              {
                text: 'Levantar de la mesa',
                role: 'destructive',
                handler: () => void seat(g, null),
              },
            ]
          : []),
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
  }

  async function print(needs: boolean) {
    if (!weddingId || printing) return;
    setPrinting(true);
    try {
      const { data: blob, error: err } = await apiClient.GET(
        '/weddings/{id}/seating/pdf',
        {
          params: {
            path: { id: weddingId },
            query: { needs: needs ? 'true' : 'false' },
          },
          parseAs: 'blob',
        },
      );
      if (err || !blob) {
        toast.error(apiMessage(err, 'No se pudo preparar el PDF'));
        return;
      }
      const how = await giveFile(
        new File(
          [blob as unknown as Blob],
          needs ? 'Mesas.pdf' : 'Mesas (sin alergias).pdf',
          { type: 'application/pdf' },
        ),
      );
      if (how === 'downloaded')
        toast.success('PDF descargado: abridlo para imprimirlo');
    } catch {
      toast.error('No se pudo preparar el PDF');
    } finally {
      setPrinting(false);
    }
  }

  const choosePrint = () =>
    void sheet({
      header: 'Imprimir el plano y quién va en cada mesa',
      buttons: [
        {
          text: 'Con alergias, para la finca',
          handler: () => void print(true),
        },
        {
          text: 'Sin alergias, para enseñarlo',
          handler: () => void print(false),
        },
        { text: 'Cancelar', role: 'cancel' },
      ],
    });

  const guestRow = (g: SeatGuest) => (
    <IonItem
      key={g.id}
      button={data?.canEdit}
      onClick={() => pick(g)}
      lines="inset"
    >
      <IonLabel className="ion-text-wrap">
        {fullName(g)}
        <p>{g.groupName}</p>
      </IonLabel>
      <IonNote slot="end" style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {g.ageGroup !== 'ADULT' && (
          <Pill tone="blue">{g.ageGroup === 'CHILD' ? 'Niño' : 'Bebé'}</Pill>
        )}
        {g.hasDiet && <Pill tone="amber">Dieta</Pill>}
        {g.rsvpStatus === 'PENDING' && <Pill>Sin resp.</Pill>}
      </IonNote>
    </IonItem>
  );

  return (
    <Screen
      title="Mesas"
      back="/tabs/home"
      onRefresh={reload}
      end={
        tables.length > 0 && (
          <IonButton disabled={printing} onClick={choosePrint}>
            {printing ? 'Preparando…' : 'Imprimir'}
          </IonButton>
        )
      }
    >
      {error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : loading || !data ? (
        <SkeletonList rows={6} />
      ) : tables.length === 0 ? (
        <EmptyState
          title="Aún no hay mesas"
          description="La organización montará el plano del salón; luego podréis sentar a cada invitado aquí."
        />
      ) : (
        <>
          <div className="bodas-card" style={{ display: 'grid', gap: 4 }}>
            <span className="bodas-big">
              {guests.length - free.length}{' '}
              <Muted>de {guests.length} sentados</Muted>
            </span>
            <Muted>
              {tables.length} mesas ·{' '}
              {free.length ? `${free.length} sin sitio` : 'todos tienen sitio'}
            </Muted>
          </div>
          <IonSegment
            value={view}
            onIonChange={(e) => setView(e.detail.value as 'free' | 'tables')}
          >
            <IonSegmentButton value="free">
              <IonLabel>Sin sitio ({free.length})</IonLabel>
            </IonSegmentButton>
            <IonSegmentButton value="tables">
              <IonLabel>Por mesas</IonLabel>
            </IonSegmentButton>
          </IonSegment>
          {view === 'free' ? (
            free.length === 0 ? (
              <EmptyState
                title="¡Todos sentados!"
                description="Podéis mover a cualquiera desde «Por mesas»."
              />
            ) : (
              <IonList inset style={{ margin: 0 }}>
                {free.map(guestRow)}
              </IonList>
            )
          ) : (
            tables.map((t) => {
              const seated = byTable.get(t.id) ?? [];
              return (
                <section key={t.id} style={{ display: 'grid', gap: 6 }}>
                  <SectionTitle
                    action={
                      <Pill
                        tone={seated.length >= t.seats ? 'green' : 'neutral'}
                      >
                        {seated.length}/{t.seats}
                      </Pill>
                    }
                  >
                    {tableName(t)}
                  </SectionTitle>
                  {seated.length === 0 ? (
                    <Muted>Mesa vacía</Muted>
                  ) : (
                    <IonList inset style={{ margin: 0 }}>
                      {seated.map(guestRow)}
                    </IonList>
                  )}
                </section>
              );
            })
          )}
          {!data.canEdit && (
            <Muted>
              El plano está cerrado: pedid cambios a vuestra coordinadora.
            </Muted>
          )}
        </>
      )}
    </Screen>
  );
}
