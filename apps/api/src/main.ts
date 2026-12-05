import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import type { Application, NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { edgeOriginMiddleware } from './infrastructure/edge/edge-origin.middleware';
import { AppLoggerService } from './infrastructure/logger/app-logger.service';
import { requestIdMiddleware } from './infrastructure/logger/request-id.middleware';

async function bootstrap() {
  // `rawBody: true` expone `req.rawBody` (Buffer del cuerpo sin parsear), que el
  // webhook de SendGrid necesita para verificar la firma sobre los bytes exactos.
  // `bufferLogs: true` retiene los logs de arranque hasta que el logger global
  // (`AppLoggerService`) esté listo, para que también salgan como JSON.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
    bufferLogs: true,
  });

  // Logger estructurado global (Pino, JSON con request-id). Reemplaza al logger
  // por defecto de Nest para toda la app.
  app.useLogger(app.get(AppLoggerService));

  // Detrás de un proxy (Caddy en local, LB en cloud): confía en la cabecera
  // para que `req.ip` sea la IP real del cliente (la usa el rate limiter).
  const expressApp = app.getHttpAdapter().getInstance() as Application;
  expressApp.set('trust proxy', 1);

  // Detrás de Cloudflare (Worker `<proyecto>-api-edge` → Cloud Run): toma la IP
  // real del cliente si la petición trae el secreto del Worker y, con
  // EDGE_ORIGIN_ENFORCE=true, bloquea el acceso directo a `*.run.app`. Sin
  // EDGE_ORIGIN_SECRET no hace nada. Ver infra/terraform/README.md.
  app.use(
    edgeOriginMiddleware({
      secret: process.env.EDGE_ORIGIN_SECRET,
      enforce: process.env.EDGE_ORIGIN_ENFORCE === 'true',
    }),
  );

  // El chat con los agentes admite fotos en base64 (hasta 4 de ~2 MB): el
  // límite por defecto de Express (100 kB) se queda corto.
  app.useBodyParser('json', { limit: '12mb' });

  // Security headers. `contentSecurityPolicy` desactivada para no romper la UI
  // de Swagger en `/docs` (la API es API-first: sirve JSON, no HTML de negocio).
  app.use(helmet({ contentSecurityPolicy: false }));

  // Correlation id por request (x-request-id) antes de cualquier ruta, para que
  // logs, interceptor y filtro de errores compartan el id.
  app.use((req: Request, res: Response, next: NextFunction) =>
    requestIdMiddleware(req, res, next),
  );

  // CORS. Los orígenes permitidos vienen de `CORS_ORIGINS` (lista separada por
  // comas), que `run.sh` deriva de stack.config.json (URLs de los frontends
  // habilitados). Sin la variable o con `*`, se reflejan los orígenes (cómodo
  // en dev — evita fricción con localhost:<port>, 127.0.0.1, *.local, etc.).
  const corsOrigins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const allowAll = corsOrigins.length === 0 || corsOrigins.includes('*');
  app.enableCors({
    origin: allowAll ? true : corsOrigins,
    credentials: true,
  });

  // Validación global. `whitelist` quita propiedades no declaradas en el DTO.
  // `forbidNonWhitelisted` devuelve 400 si llegan. `transform` aplica
  // conversiones (string → number, etc.).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // El filtro global de excepciones (`AppExceptionFilter`) se registra vía
  // `APP_FILTER` en `app.module.ts` para que reciba `ErrorLogService` por DI.

  // El spec OpenAPI se genera ANTES de aplicar el prefijo global a
  // propósito: `SwaggerModule.createDocument` refleja el prefijo que esté
  // activo en ese momento, así que si se genera después, cada ruta del doc
  // (y por tanto cada path del cliente tipado `@core/api-client`) queda
  // con `/v1/` delante. Los ~140 call sites de mobile/backoffice están
  // escritos sin el prefijo (el versionado es un detalle de transporte,
  // no del contrato) — `/v1` se añade una sola vez al `baseUrl` del
  // cliente (ver apps/mobile|backoffice/src/api/client.ts), no en cada
  // llamada. Este orden es justo lo que lo mantiene así.
  const config = new DocumentBuilder()
    .setTitle('Core API')
    .setDescription('Core API — API-first, OpenAPI spec served at /docs-json')
    .setVersion('0.0.1')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document, {
    jsonDocumentUrl: 'docs-json',
  });

  // Versionado path-based: toda la API vive bajo `/v1`. Los health checks
  // quedan fuera porque los probes de infra (Cloud Run, ECS, LB) apuntan a
  // rutas fijas sin versión.
  // Los metadatos OAuth/MCP (RFC 8414 / RFC 9728) también: los clientes los
  // buscan en `/.well-known/...` de la raíz del host.
  app.setGlobalPrefix('v1', {
    exclude: [
      'health',
      'health/live',
      '.well-known/oauth-authorization-server',
      '.well-known/oauth-protected-resource',
      // Cada proyecto con servidor MCP añade aquí la ruta de sus metadatos,
      // p. ej. '.well-known/oauth-protected-resource/v1/<proyecto>/mcp'.
    ],
  });

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
