import { useState } from 'react';
import { IonButton, IonSpinner, useIonAlert, useIonRouter } from '@ionic/react';
import { useParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { openQuoteFile, openReadingFile } from './files';
import { useSave } from './form';
import { optionName, useMoney } from './money';
import { QuoteReview } from './QuoteReview';
import { useReadings, type Details } from './quotes-read';
import { Screen } from './ui';
import { useWeddingId } from './use-my-wedding';

/** Revisar lo que se ha leído de un presupuesto antes de guardarlo. */
export function ReviewReadingPage() {
  const { id, readingId } = useParams<{ id: string; readingId: string }>();
  const { data: money, reload } = useMoney(useWeddingId());
  const { data, error, reload: again } = useReadings(id);
  const [edited, setEdited] = useState<Details | null>(null);
  const { saving, problem, run } = useSave();
  const [alert] = useIonAlert();
  const router = useIonRouter();
  const back = `/tabs/pagos/gasto/${id}`;
  const ready = data?.filter((r) => r.status === 'READ') ?? [];
  const at = ready.findIndex((r) => r.id === readingId);
  const details = edited ?? ready[at]?.details ?? null;
  const item = money?.budget.items.find((i) => i.id === id);

  /** Al siguiente por revisar; si no quedan, a sus opciones. */
  const go = () => {
    const next = ready.find((r) => r.id !== readingId);
    void reload();
    if (next) router.push(`${back}/leer/${next.id}`, 'forward', 'replace');
    else router.push(back, 'back', 'pop');
  };
  const save = () =>
    void run(
      () =>
        apiClient.POST('/wedding-quote-readings/{readingId}/save', {
          params: { path: { readingId } },
          body: details!,
        }),
      'Guardado',
      go,
    );
  const askRemove = () =>
    void alert({
      header: '¿Quitar este presupuesto?',
      message: 'Se borra lo que hemos leído y el documento.',
      buttons: [
        { text: 'Dejarlo', role: 'cancel' },
        {
          text: 'Quitarlo',
          role: 'destructive',
          handler: () =>
            void run(
              () =>
                apiClient.DELETE('/wedding-quote-readings/{readingId}', {
                  params: { path: { readingId } },
                }),
              'Quitado',
              go,
            ),
        },
      ],
    });

  return (
    <Screen
      title="Revisad lo leído"
      back={`${back}/leer`}
      footer={
        details && (
          <div className="bodas-money-foot">
            <div role="alert" className="bodas-problem">
              {problem}
            </div>
            <IonButton expand="block" disabled={saving} onClick={save}>
              {saving ? (
                <IonSpinner name="crescent" />
              ) : ready.length > 1 ? (
                'Está bien, ver el siguiente'
              ) : (
                'Está bien, guardar'
              )}
            </IonButton>
          </div>
        )
      }
    >
      {details ? (
        <>
          <QuoteReview
            details={details}
            isVenue={item?.isVenue ?? false}
            onChange={setEdited}
            onOpenFile={() => void openReadingFile(readingId)}
          />
          <IonButton
            fill="clear"
            color="danger"
            disabled={saving}
            onClick={askRemove}
          >
            Quitar sin guardar
          </IonButton>
        </>
      ) : data ? (
        <EmptyState
          title="Este presupuesto ya está guardado o quitado"
          actionLabel="Ver las opciones"
          onAction={() => router.push(back, 'back', 'pop')}
        />
      ) : error ? (
        <ErrorState onRetry={() => void again()} />
      ) : (
        <SkeletonList rows={8} />
      )}
    </Screen>
  );
}

/** Corregir después lo leído de una opción ya guardada. */
export function ChangeReadPage() {
  const { quoteId } = useParams<{ quoteId: string }>();
  const { data, error, reload } = useMoney(useWeddingId());
  const [edited, setEdited] = useState<Details | null>(null);
  const { saving, problem, run } = useSave();
  const router = useIonRouter();
  const item = data?.budget.items.find((i) =>
    i.quotes.some((q) => q.id === quoteId),
  );
  const q = item?.quotes.find((x) => x.id === quoteId);
  const details = edited ?? q?.details ?? null;
  const back = item ? `/tabs/pagos/gasto/${item.id}` : '/tabs/pagos';

  const save = () =>
    void run(
      () =>
        apiClient.PUT('/wedding-quotes/{quoteId}/details', {
          params: { path: { quoteId } },
          body: details!,
        }),
      'Guardado',
      () => {
        void reload();
        router.push(back, 'back', 'pop');
      },
    );

  return (
    <Screen
      title={q ? optionName(q) : 'Lo que leímos'}
      back={back}
      footer={
        details && (
          <div className="bodas-money-foot">
            <div role="alert" className="bodas-problem">
              {problem}
            </div>
            <IonButton
              expand="block"
              disabled={saving || !edited}
              onClick={save}
            >
              {saving ? <IonSpinner name="crescent" /> : 'Guardar'}
            </IonButton>
          </div>
        )
      }
    >
      {details ? (
        <QuoteReview
          details={details}
          isVenue={item?.isVenue ?? false}
          onChange={setEdited}
          onOpenFile={() => void openQuoteFile(quoteId)}
        />
      ) : data ? (
        <EmptyState title="Esta opción ya no existe" />
      ) : error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : (
        <SkeletonList rows={8} />
      )}
    </Screen>
  );
}
