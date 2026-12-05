import { Module } from '@nestjs/common';
import { IamModule } from '../iam/iam.module';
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
 * listado y ficha de bodas. El acceso de los novios es con enlace por email
 * (`MagicLinkUseCase` de IAM).
 */
@Module({
  imports: [IamModule],
  controllers: [WeddingVenuesController, WeddingsController],
  providers: [
    {
      provide: WEDDING_VENUE_REPOSITORY,
      useClass: PrismaWeddingVenueRepository,
    },
    { provide: WEDDING_REPOSITORY, useClass: PrismaWeddingRepository },
    WeddingActorResolver,
    VenuesUseCases,
    WeddingsUseCases,
  ],
})
export class WeddingsModule {}
