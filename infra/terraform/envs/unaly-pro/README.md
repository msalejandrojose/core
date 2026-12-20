# Unaly · entorno de PRODUCCIÓN (rama `bodas-pro`)

Mismo stack que `unaly-dev`, pero aislado: proyecto de GCP propio, base de datos
Cloud SQL con copias, dominio propio y despliegues con aprobación.

> **Pendiente**: el dominio. `unaly.example` es provisional; al decidirlo se
> cambia en `terraform.tfvars`, `apps/api/deploy/cloudrun.pro.env.yaml` y los
> workflows `deploy-unaly-pro-*.yml` (buscar `unaly.example`).

| Pieza | Dónde | Lo crea |
|---|---|---|
| API | Cloud Run `unaly-api` (proyecto `unaly-prod`, `europe-west1`) tras el Worker `unaly-api-pro-edge` → **https://api.unaly.example** | Terraform + `deploy.sh` (imagen) |
| BBDD | Cloud SQL MySQL 8 `unaly-pro` (`db-f1-micro`, 10 GB SSD), base y usuario `unaly`. Copias diarias (14) y recuperación a un punto en el tiempo (7 días). Sin IP autorizadas: solo por el conector | Terraform |
| Migraciones y seeds | Jobs `unaly-api-migrate` y `unaly-api-seed`, con el socket de Cloud SQL en `/cloudsql` | Terraform / `deploy.sh` |
| Secretos | Secret Manager `unaly-api-env` de `unaly-prod` (desde `apps/api/.env.cloudrun.pro`, no se commitea) | Terraform (contenedor) + a mano (valores) |
| Archivos | R2 `unaly-pro-archivos` (privado, Europa occidental) | Terraform |
| Backoffice | Pages `unaly-pro-backoffice` → **https://admin.unaly.example** | Terraform + `deploy-unaly-pro-backoffice.yml` |
| App de los novios | Pages `unaly-pro-app` → **https://app.unaly.example** | Terraform + `deploy-unaly-pro-app.yml` |
| Web pública | Pages `unaly-pro-web` → **https://unaly.example** | Terraform + `deploy-unaly-pro-web.yml` |
| Despliegue | Pool WIF `github` + cuenta `github-deploy` de `unaly-prod`, solo rama `bodas-pro`; Environment `unaly-pro` de GitHub para aprobar | Terraform / GitHub |
| Estado | R2 `core-tfstate`, key `unaly-pro/terraform.tfstate` | — |

Coste aproximado con poco tráfico: Cloud SQL `db-f1-micro` + disco + copias
≈ 10-15 €/mes; Cloud Run escala a cero (`min_instances = 0`) y entra casi
siempre en la capa gratuita; Pages, Worker y R2 (hasta 10 GB) en el plan
gratuito de Cloudflare. Para más carga: `db_tier = "db-g1-small"` o
`db-custom-1-3840`, y `min_instances = 1` para evitar arranques en frío.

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

3. **Terraform, primera parte** (crea la BBDD y el contenedor del secreto):

   ```bash
   cd infra/terraform/envs/unaly-pro
   cp backend.hcl.example backend.hcl
   terraform init -backend-config=backend.hcl
   terraform apply -target=module.db -target=module.api.google_secret_manager_secret.env
   terraform output -raw db_password   # → DB_PASSWORD
   ```

4. **Secretos**: `apps/api/.env.cloudrun.pro` (no se commitea), como el de dev
   pero con valores NUEVOS de pro:

   ```
   DB_SOCKET_PATH=/cloudsql/unaly-prod:europe-west1:unaly-pro
   DB_USER=unaly
   DB_PASSWORD=<terraform output -raw db_password>
   DB_NAME=unaly
   DATABASE_URL=mysql://unaly:<password>@localhost/unaly?socket=/cloudsql/unaly-prod:europe-west1:unaly-pro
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
   `Deploy Unaly PRO API` con «force_seed» (crea el esquema con
   `prisma migrate deploy` y siembra) → backoffice, app y web.
9. **Comprobar**: `curl https://api.unaly.example/health`, entrar en el
   backoffice con el admin del seed y pedir un enlace de acceso.

## Operación

- Variables no secretas: `apps/api/deploy/cloudrun.pro.env.yaml` + `terraform apply`.
- Secretos: `DEPLOY_ENV=pro apps/api/deploy/deploy.sh secrets`.
- Seeds a mano: `DEPLOY_ENV=pro apps/api/deploy/deploy.sh seed`.
- Entrar en la BBDD desde el Mac: `cloud-sql-proxy unaly-prod:europe-west1:unaly-pro`
  y conectar a `127.0.0.1:3306` con el usuario `unaly`.
- Restaurar: consola de Cloud SQL › Copias de seguridad, o clonar la instancia a
  un punto en el tiempo (`gcloud sql instances clone ... --point-in-time`).
