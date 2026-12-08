# Despliegue de la API en Cloud Run

Sirve para cualquier proyecto que salga de Core: cada rama de proyecto pone su
configuración en `deploy/project.env` (copia de `project.env.example`) y
`deploy/cloudrun.env.yaml` (copia de `cloudrun.env.example.yaml`), y llama al
workflow reutilizable `deploy-api.yml` desde el suyo. Checklist completa en
[`infra/NUEVO-PROYECTO.md`](../../../infra/NUEVO-PROYECTO.md). Los nombres de
abajo (`miapp-api`, `miapp-dev`…) son de ejemplo.

| Pieza | Dónde | Plan |
|---|---|---|
| API | Cloud Run `miapp-api`, proyecto `core-502518`, `europe-west1` | Gratuito (2 M peticiones/mes); escala a 0, máx. 1 instancia |
| Base de datos | TiDB Cloud Starter `miapp` (MySQL compatible), AWS Frankfurt | Gratuito (5 GiB), límite de gasto 0 $ |
| Fotos y archivos | Cloudflare R2, bucket privado `miapp-archivos` | Gratuito (10 GB/mes) |
| Secretos | Secret Manager `miapp-api-env` (un único `.env`) | Gratuito |

## Terraform y Cloudflare

La infraestructura de este despliegue está declarada en
[`infra/terraform/envs/<proyecto>-<entorno>`](../../../infra/terraform/README.md): el servicio,
el job de migraciones, los secretos, Artifact Registry, el acceso de GitHub
Actions (WIF) y, delante, Cloudflare (Worker proxy + WAF + rate limiting) y el
bucket R2. Desde entonces `deploy.sh` solo cambia la **imagen** del servicio y
del job; CPU, escalado y variables (incluidas las de `cloudrun.env.yaml`) se
aplican con `terraform apply`.

## Variables de entorno

- **No secretas**: `deploy/cloudrun.env.yaml` (en git, en la rama del proyecto). Se aplican en cada despliegue.
- **Secretas**: `apps/api/.env.cloudrun` (NO se commitea: está en `.gitignore`,
  `.dockerignore` y `.gcloudignore`). Se sube como versión del secreto
  `miapp-api-env` y Cloud Run lo monta en `/secrets/.env`; la API lo carga
  porque `ENV_FILE=/secrets/.env` (ver `app.module.ts`).
  Claves: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL=true`,
  `DATABASE_URL` (solo para la CLI de Prisma), `JWT_SECRET`, `GOOGLE_CLIENT_ID`,
  `GOOGLE_OAUTH_*`, `OPENAI_API_KEY`, `STORAGE_S3_ACCESS_KEY_ID`,
  `STORAGE_S3_SECRET_ACCESS_KEY`, `STORAGE_S3_ENDPOINT`, `SEED_ADMIN_*`.
- **Cifradas en el bucket (nuevo)**: todas las variables de arriba juntas en
  `gs://core-502518-env-secrets/brio-api/prod.enc.env`, cifradas con sops y la
  clave KMS `env-secrets/sops`. Se editan y publican con la app EnvManager del Mac
  (repo `msalejandrojose/secrets-mvp`). Si `SECRETS_PATH` está definida, el
  `ENTRYPOINT` de la imagen (`apps/api/docker/entrypoint.sh`) descarga el fichero
  con la cuenta de servicio `brio-api@`, lo descifra y arranca la API con esas
  variables, que mandan sobre las de `cloudrun.env.yaml` y sobre `/secrets/.env`.
  Al cambiar variables hay que forzar una revisión nueva para que las lean
  las instancias en marcha:
  `gcloud run services update brio-api --region europe-west1 --revision-suffix s$(date +%s)` (como `deploy.sh secrets`, sin tocar variables que gestiona Terraform).
  Los jobs de migraciones y de seeds pasan por el mismo entrypoint, así que también leen del bucket.

## Comandos

```bash
apps/api/deploy/deploy.sh            # construye la imagen (Cloud Build) y despliega
apps/api/deploy/deploy.sh secrets    # tras editar .env.cloudrun: nueva versión del secreto y redespliegue
apps/api/deploy/deploy.sh seed       # seeds (IAM, secciones, los del proyecto en EXTRA_SEEDS, agentes) como Cloud Run Job
```

## Migraciones (TiDB)

TiDB no admite algunas sentencias del historial (p. ej. `DROP PRIMARY KEY` y
`ADD PRIMARY KEY` en el mismo `ALTER`), así que la base de datos se creó con el
esquema final (`prisma migrate diff --from-empty`) y el historial se marcó como
aplicado (`prisma migrate resolve --applied`). Las migraciones nuevas se aplican
solas en cada despliegue (TASK-434): `deploy.sh` ejecuta el job de Cloud Run
`miapp-api-migrate` (la misma imagen que el servicio, con el comando
`prisma migrate deploy`) antes de desplegar. Si falla, no se despliega y sigue
la versión anterior. Para migrar sin desplegar: `deploy.sh migrate`. A mano,
desde `apps/api`, sigue valiendo:

```bash
set -a; . ./.env.cloudrun; set +a; npx prisma migrate deploy
```

Si una migración nueva junta varios cambios de esquema en un `ALTER TABLE`, hay
que partirla en varios (TiDB los admite de uno en uno). Además, el clúster
tiene `tidb_enable_clustered_index=OFF` para que las claves primarias se puedan
cambiar como en MySQL.

## Despliegue automático desde GitHub Actions

El workflow reutilizable `Deploy API` (`.github/workflows/deploy-api.yml`) lo
lanza el workflow del proyecto con cada push a su rama (p. ej. `miapp-dev`) que
toque la API, sus paquetes o el lockfile (y a mano desde la pestaña Actions). A la vez pasa los tests y construye las imágenes
(`deploy.sh build`); si las dos cosas van bien, `deploy.sh release` migra (si
hace falta) y despliega. No sube el secreto: usa la última versión de
`miapp-api-env` en Secret Manager (para cambiarlo, `deploy.sh secrets` desde el Mac).

Para que tarde poco:

- **Migraciones solo si hay nuevas**: el job `miapp-api-migrate` se ejecuta si
  cambia `apps/api/prisma/migrations/` entre el commit desplegado (la etiqueta
  de la imagen que sirve Cloud Run) y el nuevo; si no se puede saber, se
  ejecuta. Para forzarlo: *Run workflow* con «force_migrate», o
  `FORCE_MIGRATE=1 deploy.sh ci`. El job se apunta a la imagen nueva igualmente.
- **Seeds solo si han cambiado**: el job `miapp-api-seed` (IAM, secciones de la
  API, los del proyecto, agentes) se ejecuta justo después de migrar y antes de
  desplegar si cambian `apps/api/src/seeds/` o algún `*.controller.ts` (las
  secciones salen de sus `@RequiresPermission`) entre el commit desplegado y el
  nuevo; si no se puede saber, se ejecuta. Si falla, no se despliega y la
  siguiente vez se reintenta. Son idempotentes. Para forzarlo: *Run workflow*
  con «force_seed», o `FORCE_SEED=1 deploy.sh ci`. `deploy.sh seed` lo lanza a
  mano siempre. La cuenta de despliegue ya puede (`run.admin` y
  `iam.serviceAccountUser` de `setup-github-deploy.sh`).
- **Una sola imagen** (`api:<commit>`) para el servicio y los jobs de
  migraciones y seed. Por eso `prisma` y `dotenv` son dependencias de
  producción, y la imagen lleva `prisma/` y `prisma.config.ts`. El comando del
  job está en Terraform (`modules/cloud-run-api`) y `deploy.sh` pasa el mismo.
- **Base de dependencias aparte** (`api-deps:<huella>`, ~170 MB comprimida):
  Node + dependencias de producción (etapa `deps` del Dockerfile). La huella es
  un hash del lockfile, los `package.json`, `packages/`, `patches/` y el
  Dockerfile (`DEPS_INPUTS` en `deploy.sh`). Si ya existe una base con esa
  huella, no se instala nada; si no, se construye en Cloud Build
  (`cloudbuild-deps.yaml`, ~5 min). Para forzarla: *Run workflow* con
  «force_deps», o `FORCE_DEPS=1`.
- **La imagen de cada despliegue es una capa fina**: el código se compila en el
  runner de GitHub (o en el Mac) y `deploy/Dockerfile.app` lo pone encima de la
  base con un contexto mínimo (`dist/`, `prisma/`, `prisma.config.ts`, ~2 MB
  comprimido). El cliente de Prisma no lleva motor nativo, así que da igual
  dónde se compile; lo nativo (argon2) vive en la base, compilado en Alpine.
- **`docker-compose`** sigue construyendo la imagen completa con
  `apps/api/Dockerfile` (última etapa, `runtime`), sin base aparte.
- **Solo se guarda la imagen desplegada**: tras un despliegue correcto,
  `deploy.sh` borra de Artifact Registry todas las imágenes `api` menos la que
  sirve Cloud Run, todas las `api-deps` menos la base de esa imagen (y las
  `api-migrate` antiguas). Si algo falla antes no se borra
  nada, y las imágenes de builds fallidos se van en el siguiente despliegue
  correcto. Por eso `github-deploy` tiene `repoAdmin` en el repositorio del proyecto (`miapp`).
  Volver atrás no es cambiar de revisión en Cloud Run (la imagen anterior ya no
  existe): es revertir el commit en `miapp-dev` y dejar que se despliegue.

Se autentica en GCP sin claves (Workload Identity Federation), limitado a este
repo y a la rama `miapp-dev`. Se configura una vez con:

```bash
apps/api/deploy/setup-github-deploy.sh
```

que crea la cuenta de servicio `github-deploy` con los permisos justos, el pool
`github` y los secretos del repo `GCP_WIF_PROVIDER` y `GCP_DEPLOY_SA`.
