# Unaly · entorno de PRODUCCIÓN (rama `bodas-pro`)

Mismo stack que `unaly-dev`, pero aislado: proyecto de GCP propio, clúster de
TiDB propio, dominio propio y despliegues con aprobación.

> **Pendiente**: el dominio. `unaly.example` es provisional; al decidirlo se
> cambia en `terraform.tfvars`, `apps/api/deploy/cloudrun.pro.env.yaml` y los
> workflows `deploy-unaly-pro-*.yml` (buscar `unaly.example`).

| Pieza | Dónde | Lo crea |
|---|---|---|
| API | Cloud Run `unaly-api` (proyecto `unaly-prod`, `europe-west1`) tras el Worker `unaly-api-pro-edge` → **https://api.unaly.example** | Terraform + `deploy.sh` (imagen) |
| BBDD | TiDB Cloud Starter `unaly-pro` (Frankfurt, límite de gasto 0 $), base `unaly`. Gratis, con cuotas | A mano, fuera de Terraform |
| Migraciones y seeds | Jobs `unaly-api-migrate` y `unaly-api-seed` | Terraform / `deploy.sh` |
| Secretos | Secret Manager `unaly-api-env` de `unaly-prod` (desde `apps/api/.env.cloudrun.pro`, no se commitea) | Terraform (contenedor) + a mano (valores) |
| Archivos | R2 `unaly-pro-archivos` (privado, Europa occidental) | Terraform |
| Backoffice | Pages `unaly-pro-backoffice` → **https://admin.unaly.example** | Terraform + `deploy-unaly-pro-backoffice.yml` |
| App de los novios | Pages `unaly-pro-app` → **https://app.unaly.example** | Terraform + `deploy-unaly-pro-app.yml` |
| Web pública | Pages `unaly-pro-web` → **https://unaly.example** | Terraform + `deploy-unaly-pro-web.yml` |
| Despliegue | Pool WIF `github` + cuenta `github-deploy` de `unaly-prod`, solo rama `bodas-pro`; Environment `unaly-pro` de GitHub para aprobar | Terraform / GitHub |
| Estado | R2 `core-tfstate`, key `unaly-pro/terraform.tfstate` | — |

Coste: 0 € con poco tráfico. TiDB Starter es gratis dentro de sus cuotas
(5 GiB y 50 M Request Units al mes; con límite de gasto 0 $, al pasarlas se
frena en vez de cobrar). Cloud Run escala a cero y entra casi siempre en la capa
gratuita; Pages, Worker y R2 (hasta 10 GB) en el plan gratuito de Cloudflare.
Copias: Starter hace una copia automática diaria; para algo más (restaurar a un
punto concreto, retención larga) hay que subir a TiDB Essential o exportar con
`mysqldump` periódicamente.

## Flujo de trabajo

`bodas-dev` (dev) → PR `bodas-dev` → `bodas-pro` → push a `bodas-pro` → los
workflows `deploy-unaly-pro-*` esperan la aprobación en el Environment
`unaly-pro` → despliegan. Cada push a `bodas-dev` sigue desplegando solo dev.

## Puesta en marcha (una vez, desde el Mac mini)

Credenciales en el entorno (Llavero / `~/Projects/secrets-mvp`):
`CLOUDFLARE_API_TOKEN` (Workers, DNS, Zone Settings, WAF, R2 y Pages: Edit, con
la zona nueva incluida), `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (token R2
del estado) y `gcloud` con ADC.

1. **Dominio**: añadir la zona a Cloudflare (plan Free) y cambiar los DNS en el
   registrador. Poner el dominio real donde ahora dice `unaly.example`.
2. **Proyecto de GCP** (con facturación; si el ID `unaly-prod` está cogido, usar
   otro y cambiarlo en `terraform.tfvars` y `project.pro.env`):

   ```bash
   gcloud projects create unaly-prod --name "Unaly producción"
   gcloud billing projects link unaly-prod --billing-account <ID>
   gcloud services enable serviceusage.googleapis.com cloudresourcemanager.googleapis.com --project unaly-prod
   ```

3. **BBDD**: en TiDB Cloud, clúster Starter `unaly-pro` (Frankfurt, límite de
   gasto 0 $), distinto del de dev, con `tidb_enable_clustered_index=OFF` como
   en dev, y la base `unaly`. Esquema inicial igual que en dev (TiDB no admite
   algunas sentencias del historial): desde `apps/api`, con el `.env.cloudrun.pro`
   del paso 4 cargado,
   `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script`
   ejecutado contra la base y `prisma migrate resolve --applied <cada migración>`
   (ver `apps/api/deploy/README.md`, «Migraciones (TiDB)»). Después las
   migraciones nuevas las aplica sola cada despliegue.
   Terraform, primera parte (el contenedor del secreto):

   ```bash
   cd infra/terraform/envs/unaly-pro
   cp backend.hcl.example backend.hcl
   terraform init -backend-config=backend.hcl
   terraform apply -target=module.api.google_secret_manager_secret.env
   ```

4. **Secretos**: `apps/api/.env.cloudrun.pro` (no se commitea), como el de dev
   pero con valores NUEVOS de pro:

   ```
   DB_HOST=<host de TiDB>  DB_PORT=4000  DB_USER=<usuario.prefijo>  DB_PASSWORD=...
   DB_NAME=unaly  DB_SSL=true
   DATABASE_URL=mysql://<usuario>:<password>@<host>:4000/unaly?sslaccept=strict
   JWT_SECRET=<openssl rand -hex 48>
   NOTIFICATIONS_ENC_KEY=<openssl rand -hex 32>
   MAIL_API_KEY=<Resend, con el dominio de pro verificado>
   OPENAI_API_KEY=...
   STORAGE_S3_ENDPOINT=https://626a57498855074bf118c6a2912ee847.r2.cloudflarestorage.com
   STORAGE_S3_ACCESS_KEY_ID=...        # token R2 limitado a unaly-pro-archivos
   STORAGE_S3_SECRET_ACCESS_KEY=...
   SEED_ADMIN_EMAIL=...  SEED_ADMIN_PASSWORD=...
   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / APPLE_* si se usan
   ```

   Cada valor nuevo, también al proyecto de secretos (`secrets-mvp`, entorno
   `pro`) y al Llavero. Después:

   ```bash
   gcloud secrets versions add unaly-api-env --project unaly-prod \
     --data-file ../../../../apps/api/.env.cloudrun.pro
   ```

5. **Terraform completo**: `terraform apply`. Si el bucket `unaly-pro-archivos`
   ya existe (creado a mano para sacar su token), importarlo antes con un bloque
   `import` como en `brio-dev/imports.tf`.
6. **GitHub**:
   - Rama `bodas-pro` desde `bodas-dev` (protegida: solo por PR).
   - Secretos del repo `UNALY_PRO_GCP_WIF_PROVIDER` y `UNALY_PRO_GCP_DEPLOY_SA`
     (outputs `github_wif_provider` y `github_deploy_service_account`).
   - Environment `unaly-pro` con «Required reviewers» (tú) y rama `bodas-pro`.
   - Variable `UNALY_PRO_DEPLOY_ENABLED=true`.
7. **Fuera de Terraform**: URI de redirección
   `https://api.unaly.example/v1/auth/google/callback` en el cliente OAuth web
   de Google; dominio de pro verificado en Resend.
8. **Primer despliegue** (Actions › Run workflow, rama `bodas-pro`):
   `Deploy Unaly PRO API` con «force_seed» (siembra) → backoffice, app y web.
9. **Comprobar**: `curl https://api.unaly.example/health`, entrar en el
   backoffice con el admin del seed y pedir un enlace de acceso.

## Operación

- Variables no secretas: `apps/api/deploy/cloudrun.pro.env.yaml` + `terraform apply`.
- Secretos: `DEPLOY_ENV=pro apps/api/deploy/deploy.sh secrets`.
- Seeds a mano: `DEPLOY_ENV=pro apps/api/deploy/deploy.sh seed`.
- Entrar en la BBDD: con el cliente MySQL y los datos de conexión de TiDB Cloud (TLS).
