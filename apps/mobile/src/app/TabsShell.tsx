import { useEffect } from 'react';
import { IonIcon, IonLabel, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs } from '@ionic/react';
import { Route, useLocation } from 'react-router-dom';
import { RedirectPage } from './RedirectPage';
import { barbell, barbellOutline, restaurant, restaurantOutline, home, homeOutline, statsChart, statsChartOutline } from 'ionicons/icons';
import TodayPage from '@/features/brio/TodayPage';
import ProgressPage from '@/features/brio/progress/ProgressPage';
import GoalsPage from '@/features/brio/progress/GoalsPage';
import NewGoalPage from '@/features/brio/progress/NewGoalPage';
import ReportPage from '@/features/brio/progress/ReportPage';
import WeeklySummaryPage from '@/features/brio/progress/WeeklySummaryPage';
import MedalsPage from '@/features/brio/progress/MedalsPage';
import DigestionPage from '@/features/brio/progress/DigestionPage';
import CoachPage from '@/features/brio/coach/CoachPage';
import SharePage from '@/features/brio/progress/SharePage';
import YearPage from '@/features/brio/progress/YearPage';
import EstadisticasPage from '@/features/brio/stats/EstadisticasPage';
import SessionEditPage from '@/features/brio/performance/SessionEditPage';
import HistoryPage from '@/features/brio/performance/HistoryPage';
import DuplicatesPage from '@/features/brio/performance/DuplicatesPage';
import ExercisesPage from '@/features/brio/performance/ExercisesPage';
import ExerciseDetailPage from '@/features/brio/performance/ExerciseDetailPage';
import PerformancePage from '@/features/brio/performance/PerformancePage';
import StrengthPerfPage from '@/features/brio/performance/StrengthPerfPage';
import MusclesPage from '@/features/brio/performance/MusclesPage';
import CardioPerfPage from '@/features/brio/performance/CardioPerfPage';
import LoadPage from '@/features/brio/performance/LoadPage';
import HybridPage from '@/features/brio/performance/HybridPage';
import { RegisterSheets } from '@/features/brio/RegisterSheets';
import FoodDayPage from '@/features/brio/pages/FoodDayPage';
import RecipesPage from '@/features/brio/pages/RecipesPage';
import NewRecipePage from '@/features/brio/pages/NewRecipePage';
import RecoveryPage from '@/features/brio/pages/RecoveryPage';
import AlertsPage from '@/features/brio/pages/AlertsPage';
import { CoachOrb } from '@/features/brio/dock/CoachOrb';
import { DockOverlay } from '@/features/brio/dock/DockOverlay';
import { useDockStore } from '@/features/brio/dock/dock.store';
import NotificationsPage from '@/features/notifications/NotificationsPage';
import { useHevyAutoSync } from '@/features/brio/profile/hevy.api';
import { useLiveActivitySync } from '@/features/brio/live/useLiveActivitySync';
import { useLiveIsland } from '@/features/brio/live/useLiveIsland';
import PlanPage from '@/features/brio/plan/PlanPage';
import TrainingPage from '@/features/brio/training/TrainingPage';
import WeekTemplatePage from '@/features/brio/plan/WeekTemplatePage';
import EditSessionPage from '@/features/brio/plan/EditSessionPage';
import DietPage from '@/features/brio/plan/DietPage';
import PlanMealPage from '@/features/brio/plan/PlanMealPage';
import ShoppingPage from '@/features/brio/plan/ShoppingPage';
import FriendsPage from '@/features/brio/social/FriendsPage';
import FriendPage from '@/features/brio/social/FriendPage';
import ChallengesPage from '@/features/brio/social/ChallengesPage';
import BrioProfilePage from '@/features/brio/profile/ProfilePage';
import ConnectionsPage from '@/features/brio/profile/ConnectionsPage';
import HevyConnectPage from '@/features/brio/profile/HevyConnectPage';
import RoutinesPage from '@/features/brio/routines/RoutinesPage';
import LiveWorkoutPage from '@/features/brio/live/LiveWorkoutPage';
import RoutineEditorPage from '@/features/brio/routines/RoutineEditorPage';
import GarminConnectPage from '@/features/brio/profile/GarminConnectPage';
import { useGarminAutoSync } from '@/features/brio/profile/garmin.api';
import { useDeviceHealthAutoSync } from '@/features/brio/health/device-health';
import { useResumeSync } from '@/features/brio/app-resume-sync';
import { useReminders } from '@/features/brio/reminders/useReminders';
import DeleteAccountPage from '@/features/brio/profile/DeleteAccountPage';
import ProfilePage from '@/features/profile/ProfilePage';
import ChangePasswordPage from '@/features/profile/ChangePasswordPage';
import { useUnreadStore } from '@/features/notifications/notifications.store';
import { usePushNotifications } from '@/features/notifications/use-push-notifications';
import { useWidgetDeepLinks } from '@/features/brio/widgets/useWidgetDeepLinks';

/**
 * Pestañas: Hoy · Entrenos · + · Alimentación · Social. `also` son rutas que
 * no tienen pestaña propia y se pintan como parte de otra: Progreso, avisos y
 * ajustes se abren desde Hoy.
 */
const TABS = [
  { tab: 'today', href: '/tabs/today', label: 'Hoy', icon: homeOutline, active: home, also: ['/tabs/notifications', '/tabs/settings'] },
  { tab: 'training', href: '/tabs/entrenos', label: 'Entrenos', icon: barbellOutline, active: barbell, also: [] },
  { tab: 'food', href: '/tabs/comida', label: 'Alimentación', icon: restaurantOutline, active: restaurant, also: [] },
  // Estadísticas y progreso van juntas; Social ya no es pestaña: se entra desde Progreso.
  { tab: 'progress', href: '/tabs/progress', label: 'Progreso', icon: statsChartOutline, active: statsChart, also: ['/tabs/social'] },
] as const;

/** Pantallas de edición con el botón «Guardar» flotante: sin la barra de pestañas. */
const EDITING = [
  /^\/tabs\/entrenos\/plan\/sesion\/[^/]+$/,
  /^\/tabs\/plan\/sesion\/[^/]+$/,
  /^\/tabs\/entrenos\/rutinas\/[^/]+$/,
  /^\/tabs\/entrenos\/rendimiento\/entrenos\/(?!repetidos$)[^/]+$/,
  /^\/tabs\/today\/entreno\/[^/]+$/,
  /^\/tabs\/comida\/recetas\/nueva$/,
];

/** Rutas que cambiaron de sitio con la pestaña Entrenos: siguen valiendo en enlaces y avisos. */
const MOVED: [from: string, to: string][] = [
  ['/tabs/today/plan', '/tabs/entrenos/plan'],
  ['/tabs/progress/rendimiento', '/tabs/entrenos/rendimiento'],
  ['/tabs/settings/rutinas', '/tabs/entrenos/rutinas'],
];

/**
 * Shell del área autenticada de Brío con la barra flotante de cristal:
 * Hoy · Entrenos · orbe del coach · Comida · Progreso (con las estadísticas del mes; Social se abre desde ahí). El orbe no es una pestaña:
 * un toque abre el campo del coach (con + para registrar a mano y cámara) y
 * mantenerlo pulsado escucha lo que dices. Encima flota la píldora del momento.
 *
 * Notificaciones y Ajustes dejan de ser pestañas (el DS fija cinco): se entra
 * desde la campana y el avatar de la cabecera de Hoy, y sus rutas no cambian.
 *
 * Las hojas de registro y el snackbar se montan aquí, una sola vez, para que
 * se puedan abrir desde cualquier pestaña.
 */
export default function TabsShell() {
  useHevyAutoSync();
  // Entreno en vivo ↔ Live Activity de iOS (pantalla bloqueada e isla).
  useLiveActivitySync();
  // Descanso o entreno en curso en la isla, al salir de su pantalla.
  useLiveIsland();
  useGarminAutoSync();
  useDeviceHealthAutoSync();
  // Al volver a la app, Hoy, Entrenos y Comida se ponen al día a la vez.
  useResumeSync();
  useReminders();
  // Los widgets de la pantalla de inicio abren la app con brio://…
  useWidgetDeepLinks();
  const { pathname } = useLocation();
  const refreshUnread = useUnreadStore((s) => s.refresh);
  const dockMode = useDockStore((s) => s.mode);
  // La barra se esconde donde la pantalla tiene su propio campo abajo (chat del
  // coach), en el entreno en directo, al poner algo en el menú (su botón va abajo) y en las
  // pantallas de edición con «Guardar» flotante: así el botón queda pegado abajo, sin la barra encima.
  const barHidden = /^\/tabs\/(today\/(coach|entreno)|comida\/menu\/[^/]+\/[^/]+)$/.test(pathname) || EDITING.some((re) => re.test(pathname));

  // Push nativas: registra el dispositivo y engancha recepción/tap (no-op en
  // web/PWA). Vive aquí para arrancar una vez al entrar al área autenticada.
  usePushNotifications();

  // Contador de la campana de Hoy al entrar en el área autenticada.
  useEffect(() => {
    void refreshUnread();
  }, [refreshUnread]);

  const tabButton = ({ tab, href, label, icon, active, also }: (typeof TABS)[number]) => {
    const selected = [href, ...also].some((p) => pathname.startsWith(p));
    return (
      <IonTabButton key={tab} tab={tab} href={href} className={selected ? 'is-current' : undefined}>
        <IonIcon icon={selected ? active : icon} aria-hidden="true" />
        <IonLabel>{label}</IonLabel>
      </IonTabButton>
    );
  };

  return (
    <>
      <IonTabs>
        <IonRouterOutlet>
          <Route exact path="/tabs/today" component={TodayPage} />
          <Route exact path="/tabs/today/comida" component={FoodDayPage} />
          <Route exact path="/tabs/today/coach" component={CoachPage} />
          <Route exact path="/tabs/today/entreno" component={LiveWorkoutPage} />
          <Route exact path="/tabs/comida/recetas" component={RecipesPage} />
          <Route exact path="/tabs/comida/recetas/nueva" component={NewRecipePage} />
          <Route exact path="/tabs/today/recuperacion" component={RecoveryPage} />
          <Route exact path="/tabs/today/avisos" component={AlertsPage} />
          <Route exact path="/tabs/today/entreno/:id" component={SessionEditPage} />
          <Route exact path="/tabs/entrenos" component={TrainingPage} />
          <Route exact path="/tabs/entrenos/plan" component={PlanPage} />
          <Route exact path="/tabs/entrenos/semana-tipo" component={WeekTemplatePage} />
          {/* Rutas de antes (Plan era una pestaña): siguen funcionando en enlaces y avisos. */}
          <Route exact path="/tabs/plan">
            <RedirectPage to="/tabs/entrenos/plan" />
          </Route>
          <Route exact path="/tabs/plan/sesion/:day" render={({ match }) => <RedirectPage to={`/tabs/entrenos/plan/sesion/${match.params.day}`} />} />
          <Route exact path="/tabs/plan/dieta">
            <RedirectPage to="/tabs/comida" />
          </Route>
          <Route exact path="/tabs/plan/compra">
            <RedirectPage to="/tabs/comida/compra" />
          </Route>
          <Route exact path="/tabs/today/recetas">
            <RedirectPage to="/tabs/comida/recetas" />
          </Route>
          <Route exact path="/tabs/entrenos/plan/sesion/:day" component={EditSessionPage} />
          <Route exact path="/tabs/comida" component={DietPage} />
          <Route exact path="/tabs/comida/menu/:day/:meal" component={PlanMealPage} />
          <Route exact path="/tabs/comida/compra" component={ShoppingPage} />
          <Route exact path="/tabs/progress" component={ProgressPage} />
          <Route exact path="/tabs/progress/objetivos" component={GoalsPage} />
          <Route exact path="/tabs/progress/objetivos/nuevo" component={NewGoalPage} />
          <Route exact path="/tabs/progress/informe" component={ReportPage} />
          <Route exact path="/tabs/progress/resumen" component={WeeklySummaryPage} />
          <Route exact path="/tabs/progress/medallas" component={MedalsPage} />
          <Route exact path="/tabs/progress/digestion" component={DigestionPage} />
          <Route exact path="/tabs/progress/compartir" component={SharePage} />
          <Route exact path="/tabs/progress/anual" component={YearPage} />
          <Route exact path="/tabs/progress/estadisticas" component={EstadisticasPage} />
          <Route exact path="/tabs/entrenos/rendimiento" component={PerformancePage} />
          <Route exact path="/tabs/entrenos/rendimiento/fuerza" component={StrengthPerfPage} />
          <Route exact path="/tabs/entrenos/rendimiento/musculos" component={MusclesPage} />
          <Route exact path="/tabs/entrenos/rendimiento/cardio" component={CardioPerfPage} />
          <Route exact path="/tabs/entrenos/rendimiento/carga" component={LoadPage} />
          <Route exact path="/tabs/entrenos/rendimiento/hibrido" component={HybridPage} />
          <Route exact path="/tabs/entrenos/rendimiento/entrenos" component={HistoryPage} />
          <Route exact path="/tabs/entrenos/rendimiento/entrenos/repetidos" component={DuplicatesPage} />
          <Route exact path="/tabs/entrenos/rendimiento/entrenos/:id" component={SessionEditPage} />
          <Route exact path="/tabs/entrenos/rendimiento/ejercicios" component={ExercisesPage} />
          <Route exact path="/tabs/entrenos/rendimiento/ejercicios/:id" component={ExerciseDetailPage} />
          <Route exact path="/tabs/social" component={FriendsPage} />
          <Route exact path="/tabs/social/retos" component={ChallengesPage} />
          <Route exact path="/tabs/social/amigo/:id" component={FriendPage} />
          <Route exact path="/tabs/notifications" component={NotificationsPage} />
          <Route exact path="/tabs/settings" component={BrioProfilePage} />
          <Route exact path="/tabs/settings/conexiones" component={ConnectionsPage} />
          <Route exact path="/tabs/settings/hevy" component={HevyConnectPage} />
          <Route exact path="/tabs/entrenos/rutinas" component={RoutinesPage} />
          <Route exact path="/tabs/entrenos/rutinas/:id" component={RoutineEditorPage} />
          <Route exact path="/tabs/settings/garmin" component={GarminConnectPage} />
          <Route exact path="/tabs/settings/eliminar" component={DeleteAccountPage} />
          <Route exact path="/tabs/settings/profile" component={ProfilePage} />
          <Route exact path="/tabs/settings/change-password" component={ChangePasswordPage} />
          {MOVED.map(([from, to]) => (
            <Route key={from} path={from} render={({ location }) => <RedirectPage to={location.pathname.replace(from, to)} />} />
          ))}
          <Route exact path="/tabs">
            <RedirectPage to="/tabs/today" />
          </Route>
          <Route render={() => <RedirectPage to="/tabs/today" />} />
        </IonRouterOutlet>

        <IonTabBar
          slot="bottom"
          className={`brio-tabbar${barHidden ? ' is-hidden' : ''}${dockMode === 'listening' || dockMode === 'sending' ? ' is-quiet' : ''}`}
        >
          {tabButton(TABS[0])}
          {tabButton(TABS[1])}
          <CoachOrb tab="register" />
          {tabButton(TABS[2])}
          {tabButton(TABS[3])}
        </IonTabBar>
      </IonTabs>

      <DockOverlay hidden={barHidden} />
      <RegisterSheets />
    </>
  );
}
