# Unaly · entorno dev (rama `bodas-dev`)

| Pieza | Dónde | Lo crea |
|---|---|---|
| API | Cloud Run `unaly-api` (`core-502518`, `europe-west1`) detrás del Worker `unaly-api-edge` → **https://unaly-dev-api.ajly.online** | Terraform (configuración) + `deploy.sh` (imagen) |
| Migraciones y seeds | Jobs `unaly-api-migrate` y `unaly-api-seed` (seeds de Core + `seed-weddings` + agentes) | Terraform / `deploy.sh` |
| Secretos | Secret Manager `unaly-api-env` (el `.env` entero) | Terraform (el contenedor) + a mano (los valores) |
| BBDD | TiDB Cloud Starter `unaly` (MySQL compatible), gratis | A mano, fuera de Terraform |
| Archivos | R2 `unaly-archivos` (privado) | Terraform |
| Backoffice (organizador y fincas) | Pages `unaly-backoffice` → **https://unaly-dev-admin.ajly.online** | Terraform + `deploy-unaly-backoffice.yml` |
| App de los novios (PWA) | Pages `unaly-app` → **https://unaly-dev-app.ajly.online** | Terraform + `deploy-unaly-app.yml` |
| Web pública (landing, RSVP) | Pages `unaly-web` → **https://unaly-dev.ajly.online** | Terraform + `deploy-unaly-web.yml` |
| Despliegue desde GitHub | Pool WIF `github-unaly` + cuenta `unaly-deploy`, solo `bodas-dev` | Terraform |
| Estado de Terraform | R2 `core-tfstate`, key `unaly-dev/terraform.tfstate` | — |

## Convivencia con Brío

Unaly comparte con Brío el proyecto de GCP y la zona `ajly.online`:

- **WIF**: el pool `github`, su proveedor (limitado a `brio-dev`) y la cuenta
  `github-deploy` son de Brío. Unaly usa `github-unaly` y `unaly-deploy`
  (variables `github_wif_pool_id` y `github_deploy_account_id` del módulo) y los
  secretos del repo `UNALY_GCP_WIF_PROVIDER` y `UNALY_GCP_DEPLOY_SA`, que
  `deploy-unaly-api.yml` pasa a `deploy-api.yml`.
- **Zona**: los ajustes TLS y los rulesets de fase (WAF propio, rate limiting)
  son únicos por zona y ya los gestiona `brio-dev`, así que aquí
  `manage_zone_rules = false` (solo Worker y dominio). El rate limiting de Brío
  va por ruta, sin host, así que ya cubre el login de `unaly-api`. Las reglas
  WAF propias de Brío solo miran `brio-api.ajly.online`: para cubrir también
  `unaly-api` hay que ampliarlas en `brio-dev` (o pasar Unaly a su propio dominio
  y poner `manage_zone_rules = true`).

## Puesta en marcha (una vez, desde el Mac mini)

Credenciales en el entorno (Llavero / `~/Projects/secrets-mvp`):
`CLOUDFLARE_API_TOKEN` (Workers, DNS, WAF, R2 **y Pages: Edit**),
`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (token R2 del estado) y `gcloud`
con ADC.

1. **BBDD**: crear el clúster TiDB Cloud Starter `unaly` (Frankfurt, límite de
   gasto 0 $) y la base `unaly`. Esquema inicial como en Brío:
   `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script`
   y `prisma migrate resolve --applied` para el historial (ver
   `apps/api/deploy/README.md`, «Migraciones (TiDB)»).
2. **Secretos**: `apps/api/.env.cloudrun` (no se commitea) con `DB_HOST`,
   `DB_PORT=4000`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=unaly`, `DB_SSL=true`,
   `DATABASE_URL`, `JWT_SECRET` (nuevo: `openssl rand -hex 48`),
   `NOTIFICATIONS_ENC_KEY` (`openssl rand -hex 32`), `MAIL_API_KEY` (Resend,
   con `ajly.online` verificado), `OPENAI_API_KEY`, `STORAGE_S3_ENDPOINT`,
   `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY` (token R2 limitado
   a `unaly-archivos`) y `SEED_ADMIN_*`. Cada valor nuevo, también al proyecto
   de secretos y al Llavero.
3. **Terraform** (el servicio monta la última versión del secreto, así que el
   secreto necesita una versión antes de crear el servicio):

   ```bash
   cd infra/terraform/envs/unaly-dev
   cp backend.hcl.example backend.hcl
   terraform init -backend-config=backend.hcl
   terraform apply -target=module.api.google_secret_manager_secret.env
   gcloud secrets versions add unaly-api-env --project core-502518 \
     --data-file ../../../../apps/api/.env.cloudrun
   terraform apply
   ```

   Si `apply` dice que el bucket `unaly-archivos` ya existe (porque se creó a
   mano para sacar su token), impórtalo con un bloque `import` como en
   `brio-dev/imports.tf`.
4. **GitHub**: secretos del repo `UNALY_GCP_WIF_PROVIDER` y
   `UNALY_GCP_DEPLOY_SA` con los outputs `github_wif_provider` y
   `github_deploy_service_account`, y la Variable `UNALY_DEPLOY_ENABLED=true`.
   Hasta entonces los push a `bodas-dev` no despliegan nada.
5. **Primer despliegue**, en orden (Actions › Run workflow, rama `bodas-dev`):
   `Deploy Unaly API` con «force_seed» → `Deploy Unaly backoffice`,
   `Deploy Unaly app novios` y `Deploy Unaly web` (la web lee el blog de la API
   al compilar).
6. **Comprobar**: `curl https://unaly-dev-api.ajly.online/health`, entrar en el
   backoffice con el admin del seed y pedir un enlace de acceso.

Después, cada push a `bodas-dev` despliega lo que toque. Variables no secretas:
`apps/api/deploy/cloudrun.env.yaml` + `terraform apply`. Secretos:
`apps/api/deploy/deploy.sh secrets`.
