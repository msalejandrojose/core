import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../../../generated/prisma/client';

// Componemos el adapter a partir de las DB_* (no de DATABASE_URL) para evitar
// duplicar la connection string. La CLI de Prisma sigue leyendo DATABASE_URL
// vía prisma.config.ts, pero el runtime no lo necesita.
function buildAdapter(): PrismaMariaDb {
  // Cloud SQL desde Cloud Run: socket Unix del conector
  // (/cloudsql/<proyecto>:<región>:<instancia>) en vez de host y puerto.
  const socketPath = process.env.DB_SOCKET_PATH || undefined;
  return new PrismaMariaDb({
    ...(socketPath
      ? { socketPath }
      : { host: process.env.DB_HOST, port: Number(process.env.DB_PORT ?? 3306) }),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    // MySQL 8 usa caching_sha2_password por defecto; sin SSL el driver mariadb
    // necesita poder recuperar la public key del servidor para el handshake.
    allowPublicKeyRetrieval: true,
    // El driver espera 1 s por defecto: corto para una base de datos en otra región.
    connectTimeout: 10_000,
    // Bases de datos gestionadas (TiDB Cloud) exigen TLS: DB_SSL=true.
    // Por el socket de Cloud SQL ya va cifrado (lo hace el conector).
    ...(process.env.DB_SSL === 'true' && !socketPath ? { ssl: { rejectUnauthorized: true } } : {}),
  });
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({ adapter: buildAdapter() });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Connected to database');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
