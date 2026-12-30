import { useEffect } from 'react';
import {
  IonBadge,
  IonIcon,
  IonLabel,
  IonRouterOutlet,
  IonTabBar,
  IonTabButton,
  IonTabs,
} from '@ionic/react';
import { Redirect, Route } from 'react-router-dom';
import {
  chatbubblesOutline,
  checkboxOutline,
  homeOutline,
  peopleOutline,
  walletOutline,
} from 'ionicons/icons';
import CoupleHomePage from '@/features/wedding/CoupleHomePage';
import GuestsPage from '@/features/wedding/GuestsPage';
import TasksPage from '@/features/wedding/TasksPage';
import MoneyPage from '@/features/wedding/MoneyPage';
import ExpensePage from '@/features/wedding/ExpensePage';
import AgreementPage from '@/features/wedding/AgreementPage';
import AgreementsPage from '@/features/wedding/AgreementsPage';
import VenueOfferPage from '@/features/wedding/VenueOfferPage';
import SaveOfferPage from '@/features/wedding/SaveOfferPage';
import {
  CompareVersionsPage,
  VersionPage,
} from '@/features/wedding/MoneyVersions';
import { ReadQuotesPage } from '@/features/wedding/ReadQuotesPage';
import {
  ChangeReadPage,
  ReviewReadingPage,
} from '@/features/wedding/ReviewQuotePage';
import { SimulatePage } from '@/features/wedding/SimulatePage';
import SeatingPage from '@/features/wedding/SeatingPage';
import DeliveriesPage from '@/features/wedding/DeliveriesPage';
import AlbumPage from '@/features/wedding/AlbumPage';
import GuestMessagesPage from '@/features/wedding/GuestMessagesPage';
import GuestPortalPage from '@/features/wedding/GuestPortalPage';
import StoryPage from '@/features/wedding/StoryPage';
import SurveyPage from '@/features/wedding/SurveyPage';
import GiftsPage from '@/features/wedding/GiftsPage';
import MusicPage from '@/features/wedding/MusicPage';
import SitePage from '@/features/wedding/SitePage';
import DocumentsPage from '@/features/wedding/DocumentsPage';
import TimelinePage from '@/features/wedding/TimelinePage';
import MessagesPage from '@/features/wedding/MessagesPage';
import ThreadPage from '@/features/wedding/ThreadPage';
import AssistantPage, {
  BudgetAgentPage,
} from '@/features/wedding/AssistantPage';
import RemindersPage from '@/features/wedding/RemindersPage';
import WeddingNoticesPage from '@/features/wedding/NoticesPage';
import { useUnreadNotices } from '@/features/wedding/notices';
import { useUnreadMessages } from '@/features/wedding/messages';
import SectionScreen from '@/features/sections/SectionScreen';
import NotificationsPage from '@/features/notifications/NotificationsPage';
import SettingsPage from '@/features/settings/SettingsPage';
import AppearancePage from '@/features/settings/AppearancePage';
import DataPage from '@/features/settings/DataPage';
import ProfilePage from '@/features/profile/ProfilePage';
import ChangePasswordPage from '@/features/profile/ChangePasswordPage';
import { useUnreadStore } from '@/features/notifications/notifications.store';
import { usePushNotifications } from '@/features/notifications/use-push-notifications';

/**
 * Shell de la app de los novios: pestañas Inicio / Tareas / Invitados / Dinero /
 * Mensajes, cada una con su stack. Notificaciones y ajustes se abren desde la
 * cabecera de Inicio. La ruta base `/tabs/home` y un fallback cubren cualquier
 * ruta no reconocida (p. ej. venir de `/login` tras autenticarse).
 */
export default function TabsShell() {
  const refreshUnread = useUnreadStore((s) => s.refresh);
  const messages = useUnreadMessages((s) => s.count);
  const refreshMessages = useUnreadMessages((s) => s.refresh);
  const refreshNotices = useUnreadNotices((s) => s.refresh);

  // Push nativas: registra el dispositivo y engancha recepción/tap (no-op en
  // web/PWA). Vive aquí para arrancar una vez al entrar al área autenticada.
  usePushNotifications();

  // Contadores al entrar y, los de la boda, cada minuto con la app abierta.
  useEffect(() => {
    void refreshUnread();
    const refreshWedding = () => {
      void refreshMessages();
      void refreshNotices();
    };
    refreshWedding();
    const timer = window.setInterval(refreshWedding, 60_000);
    return () => window.clearInterval(timer);
  }, [refreshUnread, refreshMessages, refreshNotices]);

  return (
    <IonTabs className="bodas-shell">
      <IonRouterOutlet>
        <Route exact path="/tabs/home" component={CoupleHomePage} />
        <Route exact path="/tabs/home/s/:code" component={SectionScreen} />
        <Route exact path="/tabs/home/mesas" component={SeatingPage} />
        <Route exact path="/tabs/home/entregas" component={DeliveriesPage} />
        <Route exact path="/tabs/home/web" component={SitePage} />
        <Route
          exact
          path="/tabs/home/web-invitados"
          component={GuestPortalPage}
        />
        <Route exact path="/tabs/home/regalos" component={GiftsPage} />
        <Route exact path="/tabs/home/musica" component={MusicPage} />
        <Route exact path="/tabs/home/album" component={AlbumPage} />
        <Route exact path="/tabs/home/historia" component={StoryPage} />
        <Route exact path="/tabs/home/encuesta" component={SurveyPage} />
        <Route
          exact
          path="/tabs/home/mensajes-invitados"
          component={GuestMessagesPage}
        />
        <Route exact path="/tabs/home/documentos" component={DocumentsPage} />
        <Route exact path="/tabs/home/cronograma" component={TimelinePage} />
        <Route exact path="/tabs/home/asistente" component={AssistantPage} />
        <Route
          exact
          path="/tabs/tareas/recordatorios"
          component={RemindersPage}
        />
        <Route exact path="/tabs/home/recordatorios">
          <Redirect to="/tabs/tareas/recordatorios" />
        </Route>
        <Route exact path="/tabs/home/avisos" component={WeddingNoticesPage} />
        <Route exact path="/tabs/tareas" component={TasksPage} />
        <Route exact path="/tabs/invitados" component={GuestsPage} />
        <Route exact path="/tabs/home/invitados">
          <Redirect to="/tabs/invitados" />
        </Route>
        <Route exact path="/tabs/pagos" component={MoneyPage} />
        <Route exact path="/tabs/pagos/gasto/:id" component={ExpensePage} />
        <Route
          exact
          path="/tabs/pagos/finca/:quoteId"
          component={VenueOfferPage}
        />
        <Route
          exact
          path="/tabs/pagos/comparar"
          component={CompareVersionsPage}
        />
        <Route exact path="/tabs/pagos/version/:id" component={VersionPage} />
        <Route exact path="/tabs/pagos/acuerdos" component={AgreementsPage} />
        <Route
          exact
          path="/tabs/pagos/acuerdos/:id"
          component={AgreementPage}
        />
        <Route exact path="/tabs/pagos/simular" component={SimulatePage} />
        <Route
          exact
          path="/tabs/pagos/gasto/:id/leer"
          component={ReadQuotesPage}
        />
        <Route
          exact
          path="/tabs/pagos/gasto/:id/leer/:readingId"
          component={ReviewReadingPage}
        />
        <Route
          exact
          path="/tabs/pagos/leido/:quoteId"
          component={ChangeReadPage}
        />
        <Route exact path="/tabs/pagos/guardar" component={SaveOfferPage} />
        <Route exact path="/tabs/pagos/presupuesto">
          <Redirect to="/tabs/pagos" />
        </Route>
        <Route
          exact
          path="/tabs/pagos/presupuesto/agente/:code"
          component={BudgetAgentPage}
        />
        <Route exact path="/tabs/mensajes" component={MessagesPage} />
        <Route exact path="/tabs/mensajes/:id" component={ThreadPage} />
        <Route exact path="/tabs/notifications" component={NotificationsPage} />
        <Route exact path="/tabs/settings" component={SettingsPage} />
        <Route
          exact
          path="/tabs/settings/appearance"
          component={AppearancePage}
        />
        <Route exact path="/tabs/settings/datos" component={DataPage} />
        <Route exact path="/tabs/settings/profile" component={ProfilePage} />
        <Route
          exact
          path="/tabs/settings/change-password"
          component={ChangePasswordPage}
        />
        <Route exact path="/tabs">
          <Redirect to="/tabs/home" />
        </Route>
        <Route render={() => <Redirect to="/tabs/home" />} />
      </IonRouterOutlet>

      <IonTabBar slot="bottom" className="bodas-nav">
        <IonTabButton tab="home" href="/tabs/home">
          <IonIcon icon={homeOutline} aria-hidden="true" />
          <IonLabel>Inicio</IonLabel>
        </IonTabButton>
        <IonTabButton tab="tareas" href="/tabs/tareas">
          <IonIcon icon={checkboxOutline} aria-hidden="true" />
          <IonLabel>Tareas</IonLabel>
        </IonTabButton>
        <IonTabButton tab="invitados" href="/tabs/invitados">
          <IonIcon icon={peopleOutline} aria-hidden="true" />
          <IonLabel>Invitados</IonLabel>
        </IonTabButton>
        <IonTabButton tab="pagos" href="/tabs/pagos">
          <IonIcon icon={walletOutline} aria-hidden="true" />
          <IonLabel>Dinero</IonLabel>
        </IonTabButton>
        <IonTabButton tab="mensajes" href="/tabs/mensajes">
          <IonIcon icon={chatbubblesOutline} aria-hidden="true" />
          <IonLabel>Mensajes</IonLabel>
          {messages > 0 ? (
            <IonBadge color="primary">{messages}</IonBadge>
          ) : null}
        </IonTabButton>
      </IonTabBar>
    </IonTabs>
  );
}
