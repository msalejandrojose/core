import {
  IonButton,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  useIonAlert,
} from '@ionic/react';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { openDocument } from './files';
import { apiMessage, shortDay } from './format';
import { Muted, Pill, Screen, SectionTitle } from './ui';
import { useWeddingId } from './use-my-wedding';
import { useDocuments, type Doc } from './data';

const KIND: Record<Doc['kind'], string> = {
  CONTRACT: 'Contrato',
  ANNEX: 'Anexo',
  QUOTE: 'Presupuesto',
  INVOICE: 'Factura',
  MENU: 'Menú',
  FLOOR_PLAN: 'Plano',
  OTHER: 'Documento',
};

/** Documentos de la boda, con los que os toca firmar arriba. */
export default function DocumentsPage() {
  const weddingId = useWeddingId();
  const { data, error, reload, loading } = useDocuments(weddingId);
  const [alert] = useIonAlert();

  async function sign(d: Doc, decision: 'SIGNED' | 'DECLINED') {
    const { error: err } = await apiClient.POST(
      '/wedding-documents/{docId}/sign',
      {
        params: { path: { docId: d.id } },
        body: { decision },
      },
    );
    if (err) toast.warning(apiMessage(err, 'No se pudo firmar'));
    else {
      toast.success(decision === 'SIGNED' ? 'Firmado' : 'Rechazado');
      void reload();
    }
  }

  function confirmSign(d: Doc) {
    void alert({
      header: `Firmar «${d.title}»`,
      message:
        'Confirmáis que lo habéis leído y estáis de acuerdo. Queda registrado con la fecha y la versión del documento.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'No estamos de acuerdo',
          role: 'destructive',
          handler: () => void sign(d, 'DECLINED'),
        },
        { text: 'Firmar', handler: () => void sign(d, 'SIGNED') },
      ],
    });
  }

  const docs = data?.documents ?? [];
  const toSign = docs.filter((d) => d.mySignature === 'PENDING');
  const others = docs.filter((d) => d.mySignature !== 'PENDING');

  const row = (d: Doc) => (
    <IonItem key={d.id} button onClick={() => void openDocument(d.id)}>
      <IonLabel className="ion-text-wrap">
        <div style={{ fontWeight: 600 }}>{d.title}</div>
        <p>
          {KIND[d.kind]} · {shortDay(d.createdAt)}
        </p>
      </IonLabel>
      <IonNote slot="end">
        {d.mySignature === 'SIGNED' ? (
          <Pill tone="green">Firmado</Pill>
        ) : d.mySignature === 'DECLINED' ? (
          <Pill tone="plum">Rechazado</Pill>
        ) : null}
      </IonNote>
    </IonItem>
  );

  return (
    <Screen title="Documentos" back="/tabs/home" onRefresh={reload}>
      {error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : loading || !data ? (
        <SkeletonList rows={4} />
      ) : docs.length === 0 ? (
        <EmptyState
          title="Sin documentos"
          description="Aquí os dejaremos el contrato, los anexos y el plano."
        />
      ) : (
        <>
          {toSign.length > 0 && (
            <>
              <SectionTitle
                action={<Pill tone="plum">{toSign.length} por firmar</Pill>}
              >
                Os toca firmar
              </SectionTitle>
              {toSign.map((d) => (
                <div
                  key={d.id}
                  className="bodas-card"
                  style={{ display: 'grid', gap: 8 }}
                >
                  <strong>{d.title}</strong>
                  <Muted>
                    {KIND[d.kind]} · {d.file.originalName}
                  </Muted>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <IonButton
                      size="small"
                      fill="outline"
                      onClick={() => void openDocument(d.id)}
                    >
                      Leer
                    </IonButton>
                    <IonButton size="small" onClick={() => confirmSign(d)}>
                      Firmar
                    </IonButton>
                  </div>
                </div>
              ))}
            </>
          )}
          {others.length > 0 && (
            <IonList inset style={{ margin: 0 }}>
              {others.map(row)}
            </IonList>
          )}
        </>
      )}
    </Screen>
  );
}
