import {
  IonBadge,
  IonButton,
  IonCheckbox,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  useIonViewWillEnter,
} from '@ionic/react';
import {
  calendarClearOutline,
  documentTextOutline,
  globeOutline,
  heartOutline,
  giftOutline,
  gridOutline,
  imagesOutline,
  musicalNotesOutline,
  paperPlaneOutline,
  notificationsOutline,
  sparklesOutline,
  settingsOutline,
  walletOutline,
} from 'ionicons/icons';
import { useState, type CSSProperties, type ReactNode } from 'react';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/auth.store';
import { readOfflineDay } from '@/lib/offline-day';
import { useUnreadStore } from '@/features/notifications/notifications.store';
import { AppointmentList } from './AppointmentList';
import { useAppointments } from './appointments';
import { albumHint, useAlbum } from './album';
import { pendingVotes, useBudget } from './budget';
import { apiMessage, daysUntil, dueLabel, euros, personName } from './format';
import { FirstSteps } from './FirstSteps';
import { MyWeddingCard } from './MyWeddingCard';
import type { Thread } from './messages';
import { useUnreadNotices } from './notices';
import { useDocuments, useTasks } from './data';
import { forMe, partnerName, pendingOf } from './tasks';
import { giftsHint, useGifts } from './gifts';
import { deliveriesHint, useDeliveries } from './deliveries';
import { musicHint, useMusic } from './music';
import { useOnboarding } from './onboarding';
import { siteHint, useSite } from './site';
import {
  feedbackHint,
  isSurveyPending,
  useFeedback,
  useSurvey,
} from './survey';
import { daysTo, markSeen, readSeen, storyOffer } from './story';
import { StoryCard } from './StoryCard';
import { SurveyCard } from './SurveyCard';
import { Muted, Screen, SectionTitle } from './ui';
import { useLoad } from './use-load';
import { useMyWedding, useWeddingStore } from './use-my-wedding';
import { WelcomeModal } from './WelcomeModal';

type Seating = components['schemas']['SeatingDto'];

/** Inicio de la app de los novios: cuenta atrás, accesos y lo que os toca. */
export default function CoupleHomePage() {
  const wedding = useMyWedding();
  const reloadWedding = useWeddingStore((s) => s.load);
  const user = useAuthStore((s) => s.user);
  // Las generales de la app se abren desde la misma pantalla de avisos.
  const generalUnread = useUnreadStore((s) => s.unread);
  const notices = useUnreadNotices((s) => s.count) + generalUnread;
  const refreshNotices = useUnreadNotices((s) => s.refresh);
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;

  const tasks = useTasks(weddingId);
  const budget = useBudget(weddingId);
  const docs = useDocuments(weddingId);
  const deliveries = useDeliveries(weddingId);
  const appointments = useAppointments(weddingId);
  const site = useSite(weddingId);
  const album = useAlbum(weddingId);
  const steps = useOnboarding(weddingId);
  const survey = useSurvey(weddingId);
  const feedback = useFeedback(weddingId);
  const gifts = useGifts(weddingId);
  const music = useMusic(weddingId);
  const [seenStories, setSeenStories] = useState<string[] | null>(null);
  const seating = useLoad<Seating>(weddingId, () =>
    apiClient.GET('/weddings/{id}/seating', {
      params: { path: { id: weddingId! } },
    }),
  );
  const threads = useLoad<Thread[]>(weddingId, () =>
    apiClient.GET('/wedding-threads', { params: { query: { weddingId } } }),
  );

  const reloadAll = () =>
    Promise.all([
      reloadWedding(true),
      tasks.reload(),
      budget.reload(),
      docs.reload(),
      deliveries.reload(),
      site.reload(),
      album.reload(),
      survey.reload(),
      feedback.reload(),
      gifts.reload(),
      music.reload(),
      seating.reload(),
      threads.reload(),
      appointments.reload(),
      steps.reload(),
    ]);

  useIonViewWillEnter(() => {
    // Puede que la acaben de compartir.
    setSeenStories(null);
    void refreshNotices();
    if (weddingId)
      void Promise.all([
        reloadWedding(true),
        tasks.reload(),
        budget.reload(),
        threads.reload(),
        deliveries.reload(),
        site.reload(),
        album.reload(),
        survey.reload(),
        feedback.reload(),
        gifts.reload(),
        music.reload(),
        seating.reload(),
        appointments.reload(),
        steps.reload(),
      ]);
    // Ionic se queda con la primera función si no se le dice cuándo cambia.
  }, [weddingId]);

  const end = (
    <>
      <IonButton
        routerLink="/tabs/home/asistente"
        aria-label="Pregunta a Unaly"
      >
        <IonIcon slot="icon-only" icon={sparklesOutline} />
      </IonButton>
      <IonButton
        routerLink="/tabs/home/avisos"
        aria-label={notices ? `Avisos, ${notices} sin leer` : 'Avisos'}
      >
        <IonIcon slot="icon-only" icon={notificationsOutline} />
        {notices > 0 && (
          <IonBadge
            color="primary"
            style={{
              position: 'absolute',
              top: 2,
              right: 0,
              fontSize: 'var(--fs-xs)',
            }}
          >
            {notices}
          </IonBadge>
        )}
      </IonButton>
      <IonButton routerLink="/tabs/settings" aria-label="Ajustes">
        <IonIcon slot="icon-only" icon={settingsOutline} />
      </IonButton>
    </>
  );

  if (wedding.status === 'none') {
    return (
      <Screen title="Inicio" end={end}>
        <EmptyState
          title="Aún no tenéis una boda enlazada"
          description="Entrad con el enlace que os llegó por email desde la organización."
        />
      </Screen>
    );
  }
  if (wedding.status === 'error') {
    return (
      <Screen title="Inicio" end={end}>
        <ErrorState onRetry={() => void reloadWedding(true)} />
        {readOfflineDay(user?.id) && (
          <IonButton fill="outline" routerLink="/tabs/home/cronograma">
            Ver el horario guardado
          </IonButton>
        )}
      </Screen>
    );
  }

  const w = wedding.status === 'ok' ? wedding.wedding : null;
  const pending = pendingOf(tasks.data?.tasks ?? []);
  const myTasks = forMe(pending, user?.id);
  const other = w?.couple.find((c) => c.id !== user?.id);
  const votes = pendingVotes(budget.data);
  const nextPayment = [...(budget.data?.payments ?? [])]
    .filter((p) => p.status === 'PENDING' || p.status === 'OVERDUE')
    .sort((a, b) =>
      (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'),
    )[0];
  const toSign = (docs.data?.documents ?? []).filter(
    (d) => d.mySignature === 'PENDING',
  ).length;
  const unseated = (seating.data?.guests ?? []).filter(
    (g) => g.rsvpStatus !== 'DECLINED' && !g.tableId,
  ).length;
  const toDeliver = deliveriesHint(deliveries.data);
  const albumNow = albumHint(album.data);
  const giftsNow = giftsHint(gifts.data);
  const musicNow = musicHint(music.data);
  const days = daysTo(w?.date);
  const story =
    w && site.data && album.data && w.status !== 'CANCELLED' && !w.dataErasedAt
      ? storyOffer({
          days,
          published: site.data.isPublished,
          photos: album.data.photos,
          seen: seenStories ?? readSeen(w.id),
        })
      : null;
  const lastThread = (threads.data ?? []).find((t) => t.lastMessage);
  const paymentSoon =
    nextPayment &&
    (nextPayment.status === 'OVERDUE' ||
      (nextPayment.dueDate != null && daysUntil(nextPayment.dueDate) <= 14));
  const money = [
    votes.length &&
      (votes.length === 1
        ? '1 gasto por decidir'
        : `${votes.length} gastos por decidir`),
    paymentSoon &&
      `${nextPayment.status === 'OVERDUE' ? 'Pago atrasado' : 'Próximo pago'}: ${euros(nextPayment.amountCents)}`,
  ]
    .filter(Boolean)
    .join(' · ');
  // Lo que toca ahora va primero: la última semana, el día; después, los recuerdos.
  const after = days !== null && days < 0;
  const lastWeek = days !== null && days >= 0 && days <= 7;
  const albumTile = (
    <Tile
      to="/tabs/home/album"
      icon={imagesOutline}
      title="Álbum de los invitados"
      hint={albumNow.text}
      hot={albumNow.hot}
    />
  );
  const banquet = (
    <TileGroup title="El banquete">
      <Tile
        to="/tabs/home/mesas"
        icon={gridOutline}
        title="Mesas"
        hint={
          seating.data
            ? unseated
              ? `${unseated} sin sitio`
              : 'Todos sentados'
            : '…'
        }
        hot={unseated > 0}
      />
      <Tile
        to="/tabs/home/entregas"
        icon={paperPlaneOutline}
        title="Enviar a la finca"
        hint={deliveries.error ? 'A la finca' : toDeliver.text}
        hot={toDeliver.hot}
      />
    </TileGroup>
  );
  const forGuests = (
    <TileGroup title="Para vuestros invitados">
      <Tile
        to="/tabs/home/web"
        icon={globeOutline}
        title="Vuestra web"
        hint={siteHint(site.data)}
      />
      <Tile
        to="/tabs/home/regalos"
        icon={giftOutline}
        title="Lista de regalos"
        hint={giftsNow.text}
        hot={giftsNow.hot}
      />
      <Tile
        to="/tabs/home/musica"
        icon={musicalNotesOutline}
        title="Música"
        hint={musicNow.text}
        hot={musicNow.hot}
      />
      {!after && albumTile}
    </TileGroup>
  );
  const theDay = (
    <TileGroup title="El día">
      <Tile
        to="/tabs/home/cronograma"
        icon={calendarClearOutline}
        title="Horario del día"
        hint="Hora a hora"
      />
      <Tile
        to="/tabs/home/documentos"
        icon={documentTextOutline}
        title="Documentos"
        hint={toSign ? `${toSign} por firmar` : 'Nada pendiente'}
        hot={toSign > 0}
      />
    </TileGroup>
  );
  const memories = (
    <TileGroup title="Después de la boda">
      {after && albumTile}
      <Tile
        to="/tabs/home/mensajes-invitados"
        icon={heartOutline}
        title="Dedicatorias de los invitados"
        hint={feedbackHint(feedback.data)}
      />
    </TileGroup>
  );

  async function done(taskId: string) {
    const before = tasks.data;
    if (!before) return;
    // Sale de la lista ya y, si no se guarda, vuelve.
    tasks.setData({
      ...before,
      tasks: before.tasks.map((t) =>
        t.id === taskId ? { ...t, status: 'DONE' } : t,
      ),
    });
    const { error } = await apiClient.PATCH('/wedding-tasks/{taskId}', {
      params: { path: { taskId } },
      body: { status: 'DONE' },
    });
    if (error) {
      tasks.setData(before);
      toast.warning(apiMessage(error, 'No se pudo actualizar la tarea'));
      return;
    }
    toast.success('¡Hecho!');
    void tasks.reload();
  }

  return (
    <Screen title="Inicio" end={end} onRefresh={reloadAll}>
      <div>
        <h2 className="core-title" style={{ margin: '4px 4px 0' }}>
          Hola, {user?.firstName?.trim() || 'pareja'}
        </h2>
      </div>
      <MyWeddingCard progress={tasks.data?.progress} />
      {wedding.status === 'ok' && (
        <>
          <WelcomeModal
            isOpen={steps.guide?.couple?.welcome ?? false}
            wedding={wedding.wedding}
            onDone={() => steps.change({ seen: 'datos' })}
          />
          {steps.guide && (
            <FirstSteps
              guide={steps.guide}
              weddingId={wedding.wedding.id}
              change={steps.change}
              reload={steps.reload}
            />
          )}
        </>
      )}
      {isSurveyPending(survey.data) && <SurveyCard survey={survey.data} />}
      {w && story && (
        <StoryCard
          offer={story}
          wedding={w}
          siteUrl={site.data?.url}
          onDismiss={() => setSeenStories(markSeen(w.id, story.key))}
        />
      )}

      <SectionTitle
        action={
          <IonButton size="small" fill="clear" routerLink="/tabs/tareas">
            Ver todas
          </IonButton>
        }
      >
        Os toca a vosotros
      </SectionTitle>
      {money && (
        <IonList inset style={{ margin: 0 }}>
          <IonItem button detail lines="none" routerLink="/tabs/pagos">
            <IonIcon
              slot="start"
              icon={walletOutline}
              color="primary"
              aria-hidden="true"
            />
            <IonLabel className="ion-text-wrap">{money}</IonLabel>
          </IonItem>
        </IonList>
      )}
      {!tasks.data ? (
        <SkeletonList rows={3} />
      ) : myTasks.length === 0 ? (
        pending.length > 0 && other ? (
          <Muted>
            {`Nada a tu nombre. A ${partnerName(other, user?.id)} le ${pending.length === 1 ? 'toca 1' : `tocan ${pending.length}`}.`}
          </Muted>
        ) : (
          !money && <Muted>Nada pendiente por vuestra parte. ¡Disfrutad!</Muted>
        )
      ) : (
        <IonList inset style={{ margin: 0 }}>
          {myTasks.slice(0, 3).map((t) => (
            <IonItem key={t.id} lines="inset">
              <IonCheckbox
                slot="start"
                aria-label={t.title}
                disabled={!t.canUpdateStatus}
                onIonChange={() => void done(t.id)}
              />
              <IonLabel className="ion-text-wrap bodas-row">
                <div>{t.title}</div>
                <IonNote>{dueLabel(t.dueDate)}</IonNote>
              </IonLabel>
            </IonItem>
          ))}
        </IonList>
      )}

      {w && appointments.data && (
        <AppointmentList
          items={appointments.data}
          weddingId={w.id}
          canAsk={
            (w.status === 'INQUIRY' || w.status === 'BOOKED') &&
            (days === null || days > 0)
          }
          onChange={appointments.reload}
        />
      )}

      {lastThread?.lastMessage && (
        <>
          <SectionTitle>Último mensaje</SectionTitle>
          <IonList inset style={{ margin: 0 }}>
            <IonItem
              button
              routerLink={`/tabs/mensajes/${lastThread.id}`}
              detail={false}
            >
              <IonLabel className="ion-text-wrap">
                <div style={{ fontWeight: 700 }}>
                  {lastThread.lastMessage.author
                    ? personName(lastThread.lastMessage.author)
                    : 'Organización'}
                </div>
                <p>{lastThread.lastMessage.body}</p>
              </IonLabel>
              {lastThread.unread > 0 && (
                <IonBadge slot="end" color="primary">
                  {lastThread.unread}
                </IonBadge>
              )}
            </IonItem>
          </IonList>
        </>
      )}

      {after && memories}
      {lastWeek && theDay}
      {banquet}
      {forGuests}
      {!lastWeek && theDay}
      {!after && memories}
    </Screen>
  );
}

function TileGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section style={{ display: 'grid', gap: 10 }}>
      <SectionTitle>{title}</SectionTitle>
      <div className="bodas-tiles">{children}</div>
    </section>
  );
}

function Tile({
  to,
  icon,
  title,
  hint,
  hot,
}: {
  to: string;
  icon: string;
  title: string;
  hint: ReactNode;
  hot?: boolean;
}) {
  return (
    <IonItem
      routerLink={to}
      detail={false}
      lines="none"
      className="bodas-card"
      style={
        {
          '--padding-start': '0',
          '--inner-padding-end': '0',
          '--background': 'transparent',
        } as CSSProperties
      }
    >
      <div style={{ display: 'grid', gap: 6, padding: '2px 0' }}>
        <span className="core-tint-icon">
          <IonIcon icon={icon} />
        </span>
        <strong style={{ fontSize: 'var(--fs-md)' }}>{title}</strong>
        <span
          style={{
            fontSize: 'var(--fs-sm)',
            fontWeight: hot ? 700 : 500,
            color: hot ? 'var(--ion-color-primary)' : 'var(--core-muted)',
          }}
        >
          {hint}
        </span>
      </div>
    </IonItem>
  );
}
