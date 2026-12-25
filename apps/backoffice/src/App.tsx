import { Loader2 } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { NotFoundPage } from '@/components/NotFoundPage';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/layouts/AppLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { BodasLayout } from '@/features/bodas/layout/BodasLayout';

// Rutas lazy: cada página se carga en su propio chunk para reducir el bundle
// inicial. El shell (layouts, ProtectedRoute, 404) se mantiene eager.
const LoginPage = lazy(() =>
  import('@/features/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('@/features/auth/ForgotPasswordPage').then((m) => ({
    default: m.ForgotPasswordPage,
  })),
);
const ResetPasswordPage = lazy(() =>
  import('@/features/auth/ResetPasswordPage').then((m) => ({
    default: m.ResetPasswordPage,
  })),
);
const VerifyEmailPage = lazy(() =>
  import('@/features/auth/VerifyEmailPage').then((m) => ({
    default: m.VerifyEmailPage,
  })),
);
const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  })),
);
const UsersPage = lazy(() =>
  import('@/features/users/UsersPage').then((m) => ({ default: m.UsersPage })),
);
const UserDetailPage = lazy(() =>
  import('@/features/users/UserDetailPage').then((m) => ({
    default: m.UserDetailPage,
  })),
);
const RolesPage = lazy(() =>
  import('@/features/roles/RolesPage').then((m) => ({ default: m.RolesPage })),
);
const RoleDetailPage = lazy(() =>
  import('@/features/roles/RoleDetailPage').then((m) => ({
    default: m.RoleDetailPage,
  })),
);
const ApiSectionsPage = lazy(() =>
  import('@/features/api-sections/ApiSectionsPage').then((m) => ({
    default: m.ApiSectionsPage,
  })),
);
const ApiSectionDetailPage = lazy(() =>
  import('@/features/api-sections/ApiSectionDetailPage').then((m) => ({
    default: m.ApiSectionDetailPage,
  })),
);
const ProfilePage = lazy(() =>
  import('@/features/profile/ProfilePage').then((m) => ({
    default: m.ProfilePage,
  })),
);
const PostsPage = lazy(() =>
  import('@/features/blog/posts/PostsPage').then((m) => ({
    default: m.PostsPage,
  })),
);
const PostEditorPage = lazy(() =>
  import('@/features/blog/posts/PostEditorPage').then((m) => ({
    default: m.PostEditorPage,
  })),
);
const CategoriesPage = lazy(() =>
  import('@/features/blog/categories/CategoriesPage').then((m) => ({
    default: m.CategoriesPage,
  })),
);
const TagsPage = lazy(() =>
  import('@/features/blog/tags/TagsPage').then((m) => ({
    default: m.TagsPage,
  })),
);
const FilesPage = lazy(() =>
  import('@/features/files/FilesPage').then((m) => ({ default: m.FilesPage })),
);
const WhatsappPage = lazy(() =>
  import('@/features/whatsapp/WhatsappPage').then((m) => ({
    default: m.WhatsappPage,
  })),
);
const SendingAccountsPage = lazy(() =>
  import('@/features/notifications/SendingAccountsPage').then((m) => ({
    default: m.SendingAccountsPage,
  })),
);
const MessageTypesPage = lazy(() =>
  import('@/features/notifications/MessageTypesPage').then((m) => ({
    default: m.MessageTypesPage,
  })),
);
const AccountTypesPage = lazy(() =>
  import('@/features/notifications/AccountTypesPage').then((m) => ({
    default: m.AccountTypesPage,
  })),
);
const DeliveriesPage = lazy(() =>
  import('@/features/notifications/DeliveriesPage').then((m) => ({
    default: m.DeliveriesPage,
  })),
);
const DeliveryDetailPage = lazy(() =>
  import('@/features/notifications/DeliveryDetailPage').then((m) => ({
    default: m.DeliveryDetailPage,
  })),
);
const WebhookEventsPage = lazy(() =>
  import('@/features/notifications/WebhookEventsPage').then((m) => ({
    default: m.WebhookEventsPage,
  })),
);
const WebhookEventDetailPage = lazy(() =>
  import('@/features/notifications/WebhookEventDetailPage').then((m) => ({
    default: m.WebhookEventDetailPage,
  })),
);
const MessageTypeEditorPage = lazy(() =>
  import('@/features/notifications/MessageTypeEditorPage').then((m) => ({
    default: m.MessageTypeEditorPage,
  })),
);
const CountriesPage = lazy(() =>
  import('@/features/geo/countries/CountriesPage').then((m) => ({
    default: m.CountriesPage,
  })),
);
const TracksPage = lazy(() =>
  import('@/features/racing/tracks/TracksPage').then((m) => ({
    default: m.TracksPage,
  })),
);
const CircuitsPage = lazy(() =>
  import('@/features/racing/circuits/CircuitsPage').then((m) => ({
    default: m.CircuitsPage,
  })),
);
const CircuitEditorPage = lazy(() =>
  import('@/features/racing/circuits/CircuitEditorPage').then((m) => ({
    default: m.CircuitEditorPage,
  })),
);
const CarsPage = lazy(() =>
  import('@/features/racing/cars/CarsPage').then((m) => ({
    default: m.CarsPage,
  })),
);
const TerrainPage = lazy(() =>
  import('@/features/racing/terrain/TerrainPage').then((m) => ({
    default: m.TerrainPage,
  })),
);
const AiAgentsPage = lazy(() =>
  import('@/features/ai/AiAgentsPage').then((m) => ({
    default: m.AiAgentsPage,
  })),
);
const AiAgentEditorPage = lazy(() =>
  import('@/features/ai/AiAgentEditorPage').then((m) => ({
    default: m.AiAgentEditorPage,
  })),
);
const AiSkillsPage = lazy(() =>
  import('@/features/ai/AiSkillsPage').then((m) => ({
    default: m.AiSkillsPage,
  })),
);
const AiModelsPage = lazy(() =>
  import('@/features/ai/AiModelsPage').then((m) => ({
    default: m.AiModelsPage,
  })),
);
const OtaBundlesPage = lazy(() =>
  import('@/features/ota/OtaBundlesPage').then((m) => ({
    default: m.OtaBundlesPage,
  })),
);
const MobileBuildsPage = lazy(() =>
  import('@/features/mobile-builds/MobileBuildsPage').then((m) => ({
    default: m.MobileBuildsPage,
  })),
);
const AiUsagePage = lazy(() =>
  import('@/features/ai/AiUsagePage').then((m) => ({ default: m.AiUsagePage })),
);
const CoinRewardsPage = lazy(() =>
  import('@/features/racing/coin-rewards/CoinRewardsPage').then((m) => ({
    default: m.CoinRewardsPage,
  })),
);
const MatchmakingConfigPage = lazy(() =>
  import('@/features/racing/matchmaking-config/MatchmakingConfigPage').then(
    (m) => ({
      default: m.MatchmakingConfigPage,
    }),
  ),
);
const LapTimesPage = lazy(() =>
  import('@/features/racing/lap-times/LapTimesPage').then((m) => ({
    default: m.LapTimesPage,
  })),
);
const TrackPopularityPage = lazy(() =>
  import('@/features/racing/track-popularity/TrackPopularityPage').then(
    (m) => ({
      default: m.TrackPopularityPage,
    }),
  ),
);
const GrandPrixPage = lazy(() =>
  import('@/features/racing/grand-prix/GrandPrixPage').then((m) => ({
    default: m.GrandPrixPage,
  })),
);
const GrandPrixEditorPage = lazy(() =>
  import('@/features/racing/grand-prix/GrandPrixEditorPage').then((m) => ({
    default: m.GrandPrixEditorPage,
  })),
);
const RegionsPage = lazy(() =>
  import('@/features/geo/regions/RegionsPage').then((m) => ({
    default: m.RegionsPage,
  })),
);
const ProvincesPage = lazy(() =>
  import('@/features/geo/provinces/ProvincesPage').then((m) => ({
    default: m.ProvincesPage,
  })),
);
const MunicipalitiesPage = lazy(() =>
  import('@/features/geo/municipalities/MunicipalitiesPage').then((m) => ({
    default: m.MunicipalitiesPage,
  })),
);
const PostalCodesPage = lazy(() =>
  import('@/features/geo/postal-codes/PostalCodesPage').then((m) => ({
    default: m.PostalCodesPage,
  })),
);
const LeadsPage = lazy(() =>
  import('@/features/leads/LeadsPage').then((m) => ({ default: m.LeadsPage })),
);
const LeadDetailPage = lazy(() =>
  import('@/features/leads/LeadDetailPage').then((m) => ({
    default: m.LeadDetailPage,
  })),
);
const FormsListPage = lazy(() =>
  import('@/features/dynamic-forms/FormsListPage').then((m) => ({
    default: m.FormsListPage,
  })),
);
const FormDetailPage = lazy(() =>
  import('@/features/dynamic-forms/FormDetailPage').then((m) => ({
    default: m.FormDetailPage,
  })),
);
const WorkflowsListPage = lazy(() =>
  import('@/features/workflows/WorkflowsListPage').then((m) => ({
    default: m.WorkflowsListPage,
  })),
);
const WorkflowDetailPage = lazy(() =>
  import('@/features/workflows/WorkflowDetailPage').then((m) => ({
    default: m.WorkflowDetailPage,
  })),
);
const WorkflowEditorPage = lazy(() =>
  import('@/features/workflows/WorkflowEditorPage').then((m) => ({
    default: m.WorkflowEditorPage,
  })),
);
const WorkflowRunsPage = lazy(() =>
  import('@/features/workflows/WorkflowRunsPage').then((m) => ({
    default: m.WorkflowRunsPage,
  })),
);
const WorkflowRunDetailPage = lazy(() =>
  import('@/features/workflows/WorkflowRunDetailPage').then((m) => ({
    default: m.WorkflowRunDetailPage,
  })),
);
const WorkflowEventsPage = lazy(() =>
  import('@/features/workflows/WorkflowEventsPage').then((m) => ({
    default: m.WorkflowEventsPage,
  })),
);
const MagicLinkPage = lazy(() =>
  import('@/features/auth/MagicLinkPage').then((m) => ({
    default: m.MagicLinkPage,
  })),
);
const InstagramPage = lazy(() =>
  import('@/features/bodas/instagram/InstagramPage').then((m) => ({
    default: m.InstagramPage,
  })),
);
const AgentsGuard = lazy(() =>
  import('@/features/bodas/agents/AgentsPage').then((m) => ({
    default: m.AgentsGuard,
  })),
);
const AgentsPage = lazy(() =>
  import('@/features/bodas/agents/AgentsPage').then((m) => ({
    default: m.AgentsPage,
  })),
);
const ConnectorsPage = lazy(() =>
  import('@/features/bodas/agents/ConnectorsPage').then((m) => ({
    default: m.ConnectorsPage,
  })),
);
const AgentPage = lazy(() =>
  import('@/features/bodas/agents/AgentPage').then((m) => ({
    default: m.AgentPage,
  })),
);
const AppointmentsPage = lazy(() =>
  import('@/features/bodas/appointments/AppointmentsPage').then((m) => ({
    default: m.AppointmentsPage,
  })),
);
const AssistantPage = lazy(() =>
  import('@/features/bodas/assistant/AssistantPage').then((m) => ({
    default: m.AssistantPage,
  })),
);
const RemindersPage = lazy(() =>
  import('@/features/bodas/assistant/RemindersPage').then((m) => ({
    default: m.RemindersPage,
  })),
);
const BodasHome = lazy(() =>
  import('@/features/bodas/pages/WeddingsPage').then((m) => ({
    default: m.BodasHome,
  })),
);
const CatererPanelPage = lazy(() =>
  import('@/features/bodas/caterer/CatererPanelPage').then((m) => ({
    default: m.CatererPanelPage,
  })),
);
const CatererWeddingPage = lazy(() =>
  import('@/features/bodas/caterer/CatererWeddingPage').then((m) => ({
    default: m.CatererWeddingPage,
  })),
);
const WeddingsPage = lazy(() =>
  import('@/features/bodas/pages/WeddingsPage').then((m) => ({
    default: m.WeddingsPage,
  })),
);
const NewWeddingPage = lazy(() =>
  import('@/features/bodas/pages/NewWeddingPage').then((m) => ({
    default: m.NewWeddingPage,
  })),
);
const WeddingDetailPage = lazy(() =>
  import('@/features/bodas/pages/WeddingDetailPage').then((m) => ({
    default: m.WeddingDetailPage,
  })),
);
const GuestsPage = lazy(() =>
  import('@/features/bodas/guests/GuestsPage').then((m) => ({
    default: m.GuestsPage,
  })),
);
const InvitationsPage = lazy(() =>
  import('@/features/bodas/guests/InvitationsPage').then((m) => ({
    default: m.InvitationsPage,
  })),
);
const AlbumPage = lazy(() =>
  import('@/features/bodas/album/AlbumPage').then((m) => ({
    default: m.AlbumPage,
  })),
);
const MusicPage = lazy(() =>
  import('@/features/bodas/music/MusicPage').then((m) => ({
    default: m.MusicPage,
  })),
);
const MenusPage = lazy(() =>
  import('@/features/bodas/catering/MenusPage').then((m) => ({
    default: m.MenusPage,
  })),
);
const SeatingPage = lazy(() =>
  import('@/features/bodas/catering/SeatingPage').then((m) => ({
    default: m.SeatingPage,
  })),
);
const VenueDeliveriesPage = lazy(() =>
  import('@/features/bodas/deliveries/DeliveriesPage').then((m) => ({
    default: m.DeliveriesPage,
  })),
);
const HistoryPage = lazy(() =>
  import('@/features/bodas/history/HistoryPage').then((m) => ({
    default: m.HistoryPage,
  })),
);
const CatererHistoryPage = lazy(() =>
  import('@/features/bodas/history/HistoryPage').then((m) => ({
    default: m.CatererHistoryPage,
  })),
);
const WeddingNoticesPage = lazy(() =>
  import('@/features/bodas/notices/NoticesPage').then((m) => ({
    default: m.NoticesPage,
  })),
);
const TasksPage = lazy(() =>
  import('@/features/bodas/planning/TasksPage').then((m) => ({
    default: m.TasksPage,
  })),
);
const DayPage = lazy(() =>
  import('@/features/bodas/day/DayPage').then((m) => ({
    default: m.DayPage,
  })),
);
const TimelinePage = lazy(() =>
  import('@/features/bodas/planning/TimelinePage').then((m) => ({
    default: m.TimelinePage,
  })),
);
const DocumentsPage = lazy(() =>
  import('@/features/bodas/planning/DocumentsPage').then((m) => ({
    default: m.DocumentsPage,
  })),
);
const CalendarPage = lazy(() =>
  import('@/features/bodas/planning/CalendarPage').then((m) => ({
    default: m.CalendarPage,
  })),
);
const BudgetPage = lazy(() =>
  import('@/features/bodas/finance/BudgetPage').then((m) => ({
    default: m.BudgetPage,
  })),
);
const SuppliersPage = lazy(() =>
  import('@/features/bodas/finance/SuppliersPage').then((m) => ({
    default: m.SuppliersPage,
  })),
);
const BillingPage = lazy(() =>
  import('@/features/bodas/finance/BillingPage').then((m) => ({
    default: m.BillingPage,
  })),
);
const OperationsPage = lazy(() =>
  import('@/features/bodas/operations/OperationsPage').then((m) => ({
    default: m.OperationsPage,
  })),
);
const MessagesPage = lazy(() =>
  import('@/features/bodas/operations/MessagesPage').then((m) => ({
    default: m.MessagesPage,
  })),
);
const WeddingMessagesPage = lazy(() =>
  import('@/features/bodas/operations/MessagesPage').then((m) => ({
    default: m.WeddingMessagesPage,
  })),
);
const OffersPage = lazy(() =>
  import('@/features/bodas/offers/OffersPage').then((m) => ({
    default: m.OffersPage,
  })),
);
const OfferFormPage = lazy(() =>
  import('@/features/bodas/offers/OfferFormPage').then((m) => ({
    default: m.OfferFormPage,
  })),
);
const OfferPricingPage = lazy(() =>
  import('@/features/bodas/offers/OfferPricingPage').then((m) => ({
    default: m.OfferPricingPage,
  })),
);
const OfferPage = lazy(() =>
  import('@/features/bodas/offers/OfferPage').then((m) => ({
    default: m.OfferPage,
  })),
);
const VenuePanelPage = lazy(() =>
  import('@/features/bodas/pages/VenuePanelPage').then((m) => ({
    default: m.VenuePanelPage,
  })),
);
const TeamPage = lazy(() =>
  import('@/features/bodas/team/TeamPage').then((m) => ({
    default: m.TeamPage,
  })),
);
const LegalPage = lazy(() =>
  import('@/features/bodas/legal/LegalPage').then((m) => ({
    default: m.LegalPage,
  })),
);
const SurveyAnswersPage = lazy(() =>
  import('@/features/bodas/surveys/AnswersPage').then((m) => ({
    default: m.SurveyAnswersPage,
  })),
);
const SurveyQuestionsPage = lazy(() =>
  import('@/features/bodas/surveys/QuestionsPage').then((m) => ({
    default: m.SurveyQuestionsPage,
  })),
);
const WeddingSurveyPage = lazy(() =>
  import('@/features/bodas/surveys/WeddingSurveyPage').then((m) => ({
    default: m.WeddingSurveyPage,
  })),
);
const VenuesPage = lazy(() =>
  import('@/features/bodas/venues/VenuesPage').then((m) => ({
    default: m.VenuesPage,
  })),
);
const VenueDetailPage = lazy(() =>
  import('@/features/bodas/venues/VenueDetailPage').then((m) => ({
    default: m.VenueDetailPage,
  })),
);
function PageFallback() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <Loader2 className="text-muted-foreground animate-spin" size={24} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          {/* Rutas públicas */}
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/acceso" element={<MagicLinkPage />} />
          </Route>

          {/* Rutas protegidas */}
          <Route element={<ProtectedRoute />}>
            {/* Bodas: organizador, fincas y catering, cada uno con su menú */}
            <Route element={<BodasLayout />}>
              <Route index element={<BodasHome />} />
              <Route path="/bodas" element={<WeddingsPage />} />
              <Route path="/asistente" element={<AssistantPage />} />
              <Route path="/recordatorios" element={<RemindersPage />} />
              <Route path="/bodas/nueva" element={<NewWeddingPage />} />
              <Route path="/bodas/:id" element={<WeddingDetailPage />} />
              <Route path="/bodas/:id/invitados" element={<GuestsPage />} />
              <Route
                path="/bodas/:id/invitaciones"
                element={<InvitationsPage />}
              />
              <Route path="/bodas/:id/album" element={<AlbumPage />} />
              <Route path="/bodas/:id/musica" element={<MusicPage />} />
              <Route path="/bodas/:id/menus" element={<MenusPage />} />
              <Route path="/bodas/:id/mesas" element={<SeatingPage />} />
              <Route
                path="/bodas/:id/entregas"
                element={<VenueDeliveriesPage />}
              />
              <Route path="/bodas/:id/tareas" element={<TasksPage />} />
              <Route path="/bodas/:id/cronograma" element={<TimelinePage />} />
              <Route path="/bodas/:id/directo" element={<DayPage />} />
              <Route path="/bodas/:id/documentos" element={<DocumentsPage />} />
              <Route path="/bodas/:id/presupuesto" element={<BudgetPage />} />
              <Route path="/bodas/:id/operativa" element={<OperationsPage />} />
              <Route
                path="/bodas/:id/mensajes"
                element={<WeddingMessagesPage />}
              />
              <Route path="/bodas/:id/historial" element={<HistoryPage />} />
              <Route path="/avisos" element={<WeddingNoticesPage />} />
              <Route path="/mensajes" element={<MessagesPage />} />
              <Route path="/calendario" element={<CalendarPage />} />
              <Route path="/proveedores" element={<SuppliersPage />} />
              <Route path="/facturacion" element={<BillingPage />} />
              <Route path="/equipo" element={<TeamPage />} />
              <Route path="/encuestas" element={<SurveyAnswersPage />} />
              <Route
                path="/encuestas/preguntas"
                element={<SurveyQuestionsPage />}
              />
              <Route
                path="/encuestas/bodas/:weddingId"
                element={<WeddingSurveyPage />}
              />
              <Route path="/legal" element={<LegalPage />} />
              <Route path="/citas" element={<AppointmentsPage />} />
              <Route path="/agentes" element={<AgentsGuard />}>
                <Route index element={<AgentsPage />} />
                <Route path="conectores" element={<ConnectorsPage />} />
                <Route path="nuevo" element={<AgentPage />} />
                <Route path=":id" element={<AgentPage />} />
              </Route>
              <Route path="/instagram" element={<AgentsGuard />}>
                <Route index element={<InstagramPage />} />
              </Route>
              <Route path="/presupuestos" element={<OffersPage />} />
              <Route path="/presupuestos/nuevo" element={<OfferFormPage />} />
              <Route
                path="/presupuestos/precios"
                element={<OfferPricingPage />}
              />
              <Route path="/presupuestos/:id" element={<OfferPage />} />
              <Route
                path="/presupuestos/:id/editar"
                element={<OfferFormPage />}
              />
              <Route path="/fincas" element={<VenuesPage />} />
              <Route path="/fincas/:id" element={<VenueDetailPage />} />
              <Route path="/finca" element={<VenuePanelPage />} />
              <Route path="/catering" element={<CatererPanelPage />} />
              <Route
                path="/catering/bodas/:id"
                element={<CatererWeddingPage />}
              />
              <Route
                path="/catering/bodas/:id/historial"
                element={<CatererHistoryPage />}
              />
            </Route>
            {/* Plataforma (usuarios, roles, notificaciones…) */}
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/users" element={<UsersPage />} />
              <Route path="/users/:id" element={<UserDetailPage />} />
              <Route path="/roles" element={<RolesPage />} />
              <Route path="/roles/:id" element={<RoleDetailPage />} />
              <Route path="/sections" element={<ApiSectionsPage />} />
              <Route
                path="/sections/nuevo"
                element={<ApiSectionDetailPage />}
              />
              <Route path="/sections/:id" element={<ApiSectionDetailPage />} />
              <Route path="/blog/posts" element={<PostsPage />} />
              <Route path="/blog/posts/new" element={<PostEditorPage />} />
              <Route path="/blog/posts/:id" element={<PostEditorPage />} />
              <Route path="/blog/categories" element={<CategoriesPage />} />
              <Route path="/blog/tags" element={<TagsPage />} />
              <Route path="/leads" element={<LeadsPage />} />
              <Route path="/leads/:id" element={<LeadDetailPage />} />
              <Route path="/files" element={<FilesPage />} />
              <Route path="/whatsapp" element={<WhatsappPage />} />
              <Route
                path="/notifications"
                element={<Navigate to="/notifications/accounts" replace />}
              />
              <Route
                path="/notifications/accounts"
                element={<SendingAccountsPage />}
              />
              <Route
                path="/notifications/message-types"
                element={<MessageTypesPage />}
              />
              <Route
                path="/notifications/account-types"
                element={<AccountTypesPage />}
              />
              <Route
                path="/notifications/deliveries"
                element={<DeliveriesPage />}
              />
              <Route
                path="/notifications/deliveries/:id"
                element={<DeliveryDetailPage />}
              />
              <Route
                path="/notifications/webhooks"
                element={<WebhookEventsPage />}
              />
              <Route
                path="/notifications/webhooks/:id"
                element={<WebhookEventDetailPage />}
              />
              <Route
                path="/notifications/message-types/:id/editor"
                element={<MessageTypeEditorPage />}
              />
              <Route path="/ai/agents" element={<AiAgentsPage />} />
              <Route path="/ai/agents/:id" element={<AiAgentEditorPage />} />
              <Route path="/ai/skills" element={<AiSkillsPage />} />
              <Route path="/ai/models" element={<AiModelsPage />} />
              <Route path="/ai/usage" element={<AiUsagePage />} />
              <Route path="/ota/bundles" element={<OtaBundlesPage />} />
              <Route path="/ota/builds" element={<MobileBuildsPage />} />
              <Route path="/racing/circuits" element={<CircuitsPage />} />
              <Route
                path="/racing/circuits/:id"
                element={<CircuitEditorPage />}
              />
              <Route path="/racing/tracks" element={<TracksPage />} />
              <Route path="/racing/cars" element={<CarsPage />} />
              <Route path="/racing/terrain" element={<TerrainPage />} />
              <Route
                path="/racing/coin-rewards"
                element={<CoinRewardsPage />}
              />
              <Route
                path="/racing/matchmaking-config"
                element={<MatchmakingConfigPage />}
              />
              <Route path="/racing/lap-times" element={<LapTimesPage />} />
              <Route
                path="/racing/track-popularity"
                element={<TrackPopularityPage />}
              />
              <Route path="/racing/grand-prix" element={<GrandPrixPage />} />
              <Route
                path="/racing/grand-prix/new"
                element={<GrandPrixEditorPage />}
              />
              <Route
                path="/racing/grand-prix/:id"
                element={<GrandPrixEditorPage />}
              />
              <Route path="/geo/countries" element={<CountriesPage />} />
              <Route path="/geo/regions" element={<RegionsPage />} />
              <Route path="/geo/provinces" element={<ProvincesPage />} />
              <Route
                path="/geo/municipalities"
                element={<MunicipalitiesPage />}
              />
              <Route path="/geo/postal-codes" element={<PostalCodesPage />} />
              <Route path="/forms" element={<FormsListPage />} />
              <Route path="/forms/nuevo" element={<FormDetailPage />} />
              <Route path="/forms/:id" element={<FormDetailPage />} />
              <Route
                path="/workflows"
                element={<Navigate to="/workflows/definitions" replace />}
              />
              <Route
                path="/workflows/definitions"
                element={<WorkflowsListPage />}
              />
              <Route path="/workflows/nuevo" element={<WorkflowEditorPage />} />
              <Route path="/workflows/runs" element={<WorkflowRunsPage />} />
              <Route
                path="/workflows/runs/:id"
                element={<WorkflowRunDetailPage />}
              />
              <Route
                path="/workflows/events"
                element={<WorkflowEventsPage />}
              />
              <Route path="/workflows/:key" element={<WorkflowDetailPage />} />
              <Route
                path="/workflows/:key/editar"
                element={<WorkflowEditorPage />}
              />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
