import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { WEDDING_OPS_REPOSITORY } from './application/ports/wedding-ops-repository.port';
import { MessagesUseCases } from './application/use-cases/messages.use-cases';
import { OperationsUseCases } from './application/use-cases/operations.use-cases';
import { WeddingOperationsController } from './infrastructure/http/wedding-operations.controller';
import { PrismaWeddingOpsRepository } from './infrastructure/persistence/prisma-wedding-ops.repository';
import { WEDDING_APPOINTMENT_REPOSITORY } from './application/ports/wedding-appointment-repository.port';
import { AgentConnectorsUseCases } from './application/use-cases/agent-connectors.use-cases';
import { AppointmentsUseCases } from './application/use-cases/appointments.use-cases';
import {
  PublicWeddingDraftsController,
  WeddingAppointmentsController,
} from './infrastructure/http/wedding-appointments.controller';
import { PrismaWeddingAppointmentRepository } from './infrastructure/persistence/prisma-wedding-appointment.repository';
import { WEDDING_AGREEMENT_REPOSITORY } from './application/ports/wedding-agreement-repository.port';
import { WEDDING_OFFER_REPOSITORY } from './application/ports/wedding-offer-repository.port';
import { WEDDING_BUDGET_VERSION_REPOSITORY } from './application/ports/wedding-budget-version-repository.port';
import { CoupleBudgetUseCases } from './application/use-cases/couple-budget.use-cases';
import { WeddingCoupleBudgetController } from './infrastructure/http/wedding-couple-budget.controller';
import { PrismaWeddingBudgetVersionRepository } from './infrastructure/persistence/prisma-wedding-budget-version.repository';
import { AgreementsUseCases } from './application/use-cases/agreements.use-cases';
import { CoupleOfferUseCases } from './application/use-cases/couple-offer.use-cases';
import { OffersUseCases } from './application/use-cases/offers.use-cases';
import {
  CoupleOfferController,
  WeddingOffersController,
} from './infrastructure/http/wedding-offers.controller';
import {
  SupplierAgreementController,
  WeddingAgreementsController,
} from './infrastructure/http/wedding-agreements.controller';
import { PrismaWeddingAgreementRepository } from './infrastructure/persistence/prisma-wedding-agreement.repository';
import { PrismaWeddingOfferRepository } from './infrastructure/persistence/prisma-wedding-offer.repository';
import { OfferPrivacyScheduler } from './infrastructure/scheduler/offer-privacy.scheduler';
import { AppointmentPrivacyScheduler } from './infrastructure/scheduler/appointment-privacy.scheduler';
import { WEDDING_QUOTE_READING_REPOSITORY } from './application/ports/wedding-quote-reading-repository.port';
import { QuoteReadingUseCases } from './application/use-cases/quote-reading.use-cases';
import { WeddingQuoteReadingsController } from './infrastructure/http/wedding-quote-readings.controller';
import { PrismaWeddingQuoteReadingRepository } from './infrastructure/persistence/prisma-wedding-quote-reading.repository';
import { QuoteReadingScheduler } from './infrastructure/scheduler/quote-reading.scheduler';
import { AgentsModule } from '../agents/agents.module';
import { IamModule } from '../iam/iam.module';
import { WEDDING_ASSISTANT_REPOSITORY } from './application/ports/wedding-assistant-repository.port';
import { AssistantUseCases } from './application/use-cases/assistant.use-cases';
import { RemindersUseCases } from './application/use-cases/reminders.use-cases';
import { WeddingAssistantTools } from './infrastructure/assistant/wedding-assistant.tools';
import { WeddingAssistantController } from './infrastructure/http/wedding-assistant.controller';
import { PrismaWeddingAssistantRepository } from './infrastructure/persistence/prisma-wedding-assistant.repository';
import { LeadsModule } from '../leads/leads.module';
import { MailerModule } from '../mailer/mailer.module';
import { StorageModule } from '../storage/storage.module';
import { WEDDING_FINANCE_REPOSITORY } from './application/ports/wedding-finance-repository.port';
import { BillingUseCases } from './application/use-cases/billing.use-cases';
import { BudgetUseCases } from './application/use-cases/budget.use-cases';
import { WeddingFinanceController } from './infrastructure/http/wedding-finance.controller';
import { PrismaWeddingFinanceRepository } from './infrastructure/persistence/prisma-wedding-finance.repository';
import { WEDDING_PLANNING_REPOSITORY } from './application/ports/wedding-planning-repository.port';
import { DocumentsUseCases } from './application/use-cases/documents.use-cases';
import { PlanningUseCases } from './application/use-cases/planning.use-cases';
import { WeddingPlanningController } from './infrastructure/http/wedding-planning.controller';
import { PrismaWeddingPlanningRepository } from './infrastructure/persistence/prisma-wedding-planning.repository';
import { WEDDING_CATERING_REPOSITORY } from './application/ports/wedding-catering-repository.port';
import { CateringUseCases } from './application/use-cases/catering.use-cases';
import { SeatingUseCases } from './application/use-cases/seating.use-cases';
import { WeddingCateringController } from './infrastructure/http/wedding-catering.controller';
import { PrismaWeddingCateringRepository } from './infrastructure/persistence/prisma-wedding-catering.repository';
import { WEDDING_GUEST_REPOSITORY } from './application/ports/wedding-guest-repository.port';
import { GuestsUseCases } from './application/use-cases/guests.use-cases';
import { RsvpUseCases } from './application/use-cases/rsvp.use-cases';
import { WEDDING_PORTAL_REPOSITORY } from './application/ports/wedding-portal-repository.port';
import { GuestPortalUseCases } from './application/use-cases/guest-portal.use-cases';
import { PrismaWeddingPortalRepository } from './infrastructure/persistence/prisma-wedding-portal.repository';
import { WeddingPortalController } from './infrastructure/http/wedding-portal.controller';
import { RsvpController } from './infrastructure/http/rsvp.controller';
import { WeddingGuestsController } from './infrastructure/http/wedding-guests.controller';
import { PrismaWeddingGuestRepository } from './infrastructure/persistence/prisma-wedding-guest.repository';
import { WEDDING_REPOSITORY } from './application/ports/wedding-repository.port';
import { WEDDING_VENUE_REPOSITORY } from './application/ports/wedding-venue-repository.port';
import { VenuesUseCases } from './application/use-cases/venues.use-cases';
import { WeddingActorResolver } from './application/use-cases/wedding-actor.resolver';
import { WeddingsUseCases } from './application/use-cases/weddings.use-cases';
import { WeddingVenuesController } from './infrastructure/http/wedding-venues.controller';
import { WeddingsController } from './infrastructure/http/weddings.controller';
import {
  SupplierDayController,
  WeddingDayController,
} from './infrastructure/http/wedding-day.controller';
import { PrismaWeddingDayRepository } from './infrastructure/persistence/prisma-wedding-day.repository';
import { WEDDING_DAY_REPOSITORY } from './application/ports/wedding-day-repository.port';
import { DayUseCases } from './application/use-cases/day.use-cases';
import { WeddingDeliveriesController } from './infrastructure/http/wedding-deliveries.controller';
import { PrismaWeddingDeliveryRepository } from './infrastructure/persistence/prisma-wedding-delivery.repository';
import { WEDDING_DELIVERY_REPOSITORY } from './application/ports/wedding-delivery-repository.port';
import { DeliveryNoticeScheduler } from './infrastructure/scheduler/delivery-notice.scheduler';
import { DeliveriesUseCases } from './application/use-cases/deliveries.use-cases';
import {
  AlbumDownloadController,
  GuestAlbumController,
  WeddingAlbumController,
} from './infrastructure/http/wedding-album.controller';
import { AlbumDownloadTokenService } from './infrastructure/http/album-download-token.service';
import { PrismaWeddingAlbumRepository } from './infrastructure/persistence/prisma-wedding-album.repository';
import { WEDDING_ALBUM_REPOSITORY } from './application/ports/wedding-album-repository.port';
import { AlbumExpiryScheduler } from './infrastructure/scheduler/album-expiry.scheduler';
import { AlbumEraser } from './application/use-cases/album-eraser';
import { AlbumFiles } from './application/use-cases/album-files';
import { AlbumUseCases } from './application/use-cases/album.use-cases';
import { GuestAlbumUseCases } from './application/use-cases/guest-album.use-cases';
import { DynamicFormsModule } from '../dynamic-forms/dynamic-forms.module';
import { WEDDING_SURVEY_REPOSITORY } from './application/ports/wedding-survey-repository.port';
import { CoupleSurveyUseCases } from './application/use-cases/couple-survey.use-cases';
import { GuestSurveyUseCases } from './application/use-cases/guest-survey.use-cases';
import { SurveyAdminUseCases } from './application/use-cases/survey-admin.use-cases';
import { SurveyMailUseCases } from './application/use-cases/survey-mail.use-cases';
import { VenueReviewsUseCases } from './application/use-cases/venue-reviews.use-cases';
import { SurveyTokenService } from './infrastructure/http/survey-token.service';
import {
  CoupleSurveyController,
  GuestSurveyController,
  PublicVenueReviewsController,
  VenueReviewsController,
  WeddingSurveysController,
} from './infrastructure/http/wedding-surveys.controller';
import { PrismaWeddingSurveyRepository } from './infrastructure/persistence/prisma-wedding-survey.repository';
import { SurveyMailScheduler } from './infrastructure/scheduler/survey-mail.scheduler';
import { WEDDING_LEGAL_REPOSITORY } from './application/ports/wedding-legal-repository.port';
import { WEDDING_ERASURE_REPOSITORY } from './application/ports/wedding-erasure-repository.port';
import { ErasureUseCases } from './application/use-cases/erasure.use-cases';
import { PrismaWeddingErasureRepository } from './infrastructure/persistence/prisma-wedding-erasure.repository';
import { LegalUseCases } from './application/use-cases/legal.use-cases';
import { WeddingLegalController } from './infrastructure/http/wedding-legal.controller';
import { PrismaWeddingLegalRepository } from './infrastructure/persistence/prisma-wedding-legal.repository';
import { DataRetentionScheduler } from './infrastructure/scheduler/data-retention.scheduler';
import { WEDDING_HISTORY_REPOSITORY } from './application/ports/wedding-history-repository.port';
import { WEDDING_NOTICE_REPOSITORY } from './application/ports/wedding-notice-repository.port';
import { HistoryUseCases } from './application/use-cases/history.use-cases';
import { NoticesUseCases } from './application/use-cases/notices.use-cases';
import { WeddingHistoryController } from './infrastructure/http/wedding-history.controller';
import { WeddingNoticesController } from './infrastructure/http/wedding-notices.controller';
import { PrismaWeddingHistoryRepository } from './infrastructure/persistence/prisma-wedding-history.repository';
import { PrismaWeddingNoticeRepository } from './infrastructure/persistence/prisma-wedding-notice.repository';
import { NoticeScheduler } from './infrastructure/scheduler/notice.scheduler';
import { WEDDING_CATERER_REPOSITORY } from './application/ports/wedding-caterer-repository.port';
import { CatererUseCases } from './application/use-cases/caterer.use-cases';
import { WeddingCatererController } from './infrastructure/http/wedding-caterer.controller';
import { PrismaWeddingCatererRepository } from './infrastructure/persistence/prisma-wedding-caterer.repository';
import { CatererNoticeScheduler } from './infrastructure/scheduler/caterer-notice.scheduler';
import { WEDDING_GIFT_REPOSITORY } from './application/ports/wedding-gift-repository.port';
import { GiftsUseCases } from './application/use-cases/gifts.use-cases';
import { GuestGiftsUseCases } from './application/use-cases/guest-gifts.use-cases';
import { WEDDING_MUSIC_REPOSITORY } from './application/ports/wedding-music-repository.port';
import { GuestMusicUseCases } from './application/use-cases/guest-music.use-cases';
import { MusicRequests } from './application/use-cases/music-requests';
import { MusicUseCases } from './application/use-cases/music.use-cases';
import {
  GuestMusicController,
  WeddingMusicController,
} from './infrastructure/http/wedding-music.controller';
import { PrismaWeddingMusicRepository } from './infrastructure/persistence/prisma-wedding-music.repository';
import {
  GuestGiftsController,
  WeddingGiftsController,
} from './infrastructure/http/wedding-gifts.controller';
import { PrismaWeddingGiftRepository } from './infrastructure/persistence/prisma-wedding-gift.repository';
import { WEDDING_SITE_REPOSITORY } from './application/ports/wedding-site-repository.port';
import { GuestSiteUseCases } from './application/use-cases/guest-site.use-cases';
import { SiteEraser } from './application/use-cases/site-eraser';
import { SiteFiles } from './application/use-cases/site-files';
import { SiteUseCases } from './application/use-cases/site.use-cases';
import {
  GuestSiteController,
  WeddingSiteController,
} from './infrastructure/http/wedding-site.controller';
import { PrismaWeddingSiteRepository } from './infrastructure/persistence/prisma-wedding-site.repository';
import { WEDDING_ONBOARDING_REPOSITORY } from './application/ports/wedding-onboarding-repository.port';
import { OnboardingUseCases } from './application/use-cases/onboarding.use-cases';
import { WeddingOnboardingController } from './infrastructure/http/wedding-onboarding.controller';
import { PrismaWeddingOnboardingRepository } from './infrastructure/persistence/prisma-wedding-onboarding.repository';
import { WeddingTeamController } from './infrastructure/http/wedding-team.controller';
import { PrismaWeddingTeamRepository } from './infrastructure/persistence/prisma-wedding-team.repository';
import { WEDDING_TEAM_REPOSITORY } from './application/ports/wedding-team-repository.port';
import { TeamUseCases } from './application/use-cases/team.use-cases';
import { PrismaWeddingVenueRepository } from './infrastructure/persistence/prisma-wedding-venue.repository';
import { PrismaWeddingRepository } from './infrastructure/persistence/prisma-wedding.repository';

/**
 * Herramienta de gestión de bodas (rama bodas-dev). Fase 1: perfiles
 * (organizador, finca, novios), fincas con sus espacios y equipo, y alta,
 * listado y ficha de bodas. Fase 2: invitados por grupos, envío de
 * invitaciones (email / WhatsApp) y confirmación pública con token (RSVP).
 * Fase 3: carta de la finca, menús de la boda, hoja de cocina y mesas.
 * Fase 4: tareas por fases, cronograma, calendario y documentos con firma.
 * Fase 5: proveedores, presupuesto con voto de los novios, pagos y facturas.
 * Fase 6: disponibilidad, personal y espacios de la finca, y mensajes.
 * El acceso de los novios es con enlace por email (`MagicLinkUseCase` de IAM).
 * Agentes de IA (cada uno para un tipo de persona, con herramientas que solo
 * leen o dejan borradores), citas para probar el menú o visitar la finca, y recordatorios con avisos automáticos.
 * El día de la boda en directo, con enlace sin cuenta para los proveedores.
 * Portal del invitado: los detalles de la boda en su mismo enlace.
 * Web de cada boda, con cuenta y contraseña para lo de cada invitado.
 * Entregas a la finca: plazos, foto de lo entregado y cambios posteriores.
 * Álbum de los invitados: fotos desde un QR, sin cuenta, durante seis meses.
 * Encuestas tras la boda, con las preguntas en formularios dinámicos, y reseñas
 * públicas de las fincas.
 * Historial de cambios de cada boda y avisos por persona, con preferencias.
 * Catering con cuenta propia, separado de la finca (`domain/services/caterer.ts`).
 * Equipo y permisos: cuatro roles con niveles por área (`domain/services/team.ts`).
 * Primeros pasos de cada perfil, que se marcan solos (`onboarding.ts`).
 * Presupuestos de la finca a parejas sin boda aquí, con firma opcional.
 * Lo legal: textos con versiones que se aceptan al entrar, acuerdos con las
 * fincas, papelera, borrado de datos por plazo y peticiones de los invitados.
 */
@Module({
  imports: [
    IamModule,
    MailerModule,
    StorageModule,
    AgentsModule,
    LeadsModule,
    DynamicFormsModule,
    JwtModule.register({}),
  ],
  controllers: [
    WeddingVenuesController,
    WeddingsController,
    WeddingGuestsController,
    RsvpController,
    WeddingPortalController,
    WeddingSiteController,
    GuestSiteController,
    WeddingGiftsController,
    GuestGiftsController,
    WeddingMusicController,
    GuestMusicController,
    WeddingCateringController,
    WeddingPlanningController,
    WeddingFinanceController,
    WeddingCoupleBudgetController,
    WeddingQuoteReadingsController,
    WeddingOperationsController,
    WeddingAssistantController,
    WeddingAppointmentsController,
    PublicWeddingDraftsController,
    WeddingTeamController,
    WeddingOnboardingController,
    WeddingDayController,
    SupplierDayController,
    WeddingDeliveriesController,
    WeddingAlbumController,
    AlbumDownloadController,
    GuestAlbumController,
    CoupleSurveyController,
    GuestSurveyController,
    VenueReviewsController,
    PublicVenueReviewsController,
    WeddingSurveysController,
    WeddingLegalController,
    WeddingHistoryController,
    WeddingNoticesController,
    WeddingCatererController,
    WeddingOffersController,
    CoupleOfferController,
    WeddingAgreementsController,
    SupplierAgreementController,
  ],
  providers: [
    {
      provide: WEDDING_OFFER_REPOSITORY,
      useClass: PrismaWeddingOfferRepository,
    },
    OffersUseCases,
    CoupleOfferUseCases,
    {
      provide: WEDDING_AGREEMENT_REPOSITORY,
      useClass: PrismaWeddingAgreementRepository,
    },
    AgreementsUseCases,
    CoupleBudgetUseCases,
    {
      provide: WEDDING_BUDGET_VERSION_REPOSITORY,
      useClass: PrismaWeddingBudgetVersionRepository,
    },
    OfferPrivacyScheduler,
    {
      provide: WEDDING_VENUE_REPOSITORY,
      useClass: PrismaWeddingVenueRepository,
    },
    { provide: WEDDING_REPOSITORY, useClass: PrismaWeddingRepository },
    { provide: WEDDING_TEAM_REPOSITORY, useClass: PrismaWeddingTeamRepository },
    TeamUseCases,
    { provide: WEDDING_DAY_REPOSITORY, useClass: PrismaWeddingDayRepository },
    DayUseCases,
    {
      provide: WEDDING_DELIVERY_REPOSITORY,
      useClass: PrismaWeddingDeliveryRepository,
    },
    DeliveriesUseCases,
    DeliveryNoticeScheduler,
    {
      provide: WEDDING_ALBUM_REPOSITORY,
      useClass: PrismaWeddingAlbumRepository,
    },
    AlbumFiles,
    AlbumEraser,
    AlbumDownloadTokenService,
    AlbumUseCases,
    GuestAlbumUseCases,
    AlbumExpiryScheduler,
    {
      provide: WEDDING_SURVEY_REPOSITORY,
      useClass: PrismaWeddingSurveyRepository,
    },
    SurveyTokenService,
    CoupleSurveyUseCases,
    GuestSurveyUseCases,
    SurveyAdminUseCases,
    SurveyMailUseCases,
    VenueReviewsUseCases,
    SurveyMailScheduler,
    {
      provide: WEDDING_LEGAL_REPOSITORY,
      useClass: PrismaWeddingLegalRepository,
    },
    {
      provide: WEDDING_ERASURE_REPOSITORY,
      useClass: PrismaWeddingErasureRepository,
    },
    ErasureUseCases,
    LegalUseCases,
    DataRetentionScheduler,
    {
      provide: WEDDING_HISTORY_REPOSITORY,
      useClass: PrismaWeddingHistoryRepository,
    },
    HistoryUseCases,
    {
      provide: WEDDING_NOTICE_REPOSITORY,
      useClass: PrismaWeddingNoticeRepository,
    },
    NoticesUseCases,
    NoticeScheduler,
    {
      provide: WEDDING_CATERER_REPOSITORY,
      useClass: PrismaWeddingCatererRepository,
    },
    CatererUseCases,
    CatererNoticeScheduler,
    WeddingActorResolver,
    VenuesUseCases,
    WeddingsUseCases,
    {
      provide: WEDDING_ONBOARDING_REPOSITORY,
      useClass: PrismaWeddingOnboardingRepository,
    },
    OnboardingUseCases,
    {
      provide: WEDDING_GUEST_REPOSITORY,
      useClass: PrismaWeddingGuestRepository,
    },
    GuestsUseCases,
    RsvpUseCases,
    {
      provide: WEDDING_PORTAL_REPOSITORY,
      useClass: PrismaWeddingPortalRepository,
    },
    GuestPortalUseCases,
    { provide: WEDDING_SITE_REPOSITORY, useClass: PrismaWeddingSiteRepository },
    SiteFiles,
    SiteEraser,
    SiteUseCases,
    GuestSiteUseCases,
    { provide: WEDDING_GIFT_REPOSITORY, useClass: PrismaWeddingGiftRepository },
    GiftsUseCases,
    GuestGiftsUseCases,
    {
      provide: WEDDING_MUSIC_REPOSITORY,
      useClass: PrismaWeddingMusicRepository,
    },
    MusicRequests,
    MusicUseCases,
    GuestMusicUseCases,
    {
      provide: WEDDING_CATERING_REPOSITORY,
      useClass: PrismaWeddingCateringRepository,
    },
    CateringUseCases,
    SeatingUseCases,
    {
      provide: WEDDING_PLANNING_REPOSITORY,
      useClass: PrismaWeddingPlanningRepository,
    },
    PlanningUseCases,
    DocumentsUseCases,
    {
      provide: WEDDING_FINANCE_REPOSITORY,
      useClass: PrismaWeddingFinanceRepository,
    },
    BudgetUseCases,
    BillingUseCases,
    { provide: WEDDING_OPS_REPOSITORY, useClass: PrismaWeddingOpsRepository },
    OperationsUseCases,
    MessagesUseCases,
    {
      provide: WEDDING_ASSISTANT_REPOSITORY,
      useClass: PrismaWeddingAssistantRepository,
    },
    RemindersUseCases,
    {
      provide: WEDDING_APPOINTMENT_REPOSITORY,
      useClass: PrismaWeddingAppointmentRepository,
    },
    AppointmentsUseCases,
    AppointmentPrivacyScheduler,
    {
      provide: WEDDING_QUOTE_READING_REPOSITORY,
      useClass: PrismaWeddingQuoteReadingRepository,
    },
    QuoteReadingUseCases,
    QuoteReadingScheduler,
    AgentConnectorsUseCases,
    AssistantUseCases,
    WeddingAssistantTools,
  ],
  // Para avisar desde otros módulos (Instagram).
  exports: [NoticesUseCases],
})
export class WeddingsModule {}
