import { Module } from '@nestjs/common';
import { IamModule } from '../iam/iam.module';
import { MailerModule } from '../mailer/mailer.module';
import { WEDDING_GUEST_REPOSITORY } from './application/ports/wedding-guest-repository.port';
import { GuestsUseCases } from './application/use-cases/guests.use-cases';
import { RsvpUseCases } from './application/use-cases/rsvp.use-cases';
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
import { PrismaWeddingVenueRepository } from './infrastructure/persistence/prisma-wedding-venue.repository';
import { PrismaWeddingRepository } from './infrastructure/persistence/prisma-wedding.repository';

/**
 * Herramienta de gestión de bodas (rama bodas-dev). Fase 1: perfiles
 * (organizador, finca, novios), fincas con sus espacios y equipo, y alta,
 * listado y ficha de bodas. Fase 2: invitados por grupos, envío de
 * invitaciones (email / WhatsApp) y confirmación pública con token (RSVP). El acceso de los novios es con enlace por email
 * (`MagicLinkUseCase` de IAM).
 */
@Module({
  imports: [IamModule, MailerModule],
  controllers: [
    WeddingVenuesController,
    WeddingsController,
    WeddingGuestsController,
    RsvpController,
  ],
  providers: [
    {
      provide: WEDDING_VENUE_REPOSITORY,
      useClass: PrismaWeddingVenueRepository,
    },
    { provide: WEDDING_REPOSITORY, useClass: PrismaWeddingRepository },
    WeddingActorResolver,
    VenuesUseCases,
    WeddingsUseCases,
    {
      provide: WEDDING_GUEST_REPOSITORY,
      useClass: PrismaWeddingGuestRepository,
    },
    GuestsUseCases,
    RsvpUseCases,
  ],
})
export class WeddingsModule {}
