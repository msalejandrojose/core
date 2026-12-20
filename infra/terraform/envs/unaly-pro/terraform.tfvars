# Valores NO secretos del entorno unaly-pro. Los tokens van por variables de
# entorno (CLOUDFLARE_API_TOKEN, AWS_* del backend, credenciales de gcloud).
#
# PENDIENTE: dominio de producción. `unaly.example` es provisional (buscar
# "unaly.example" también en apps/api/deploy/cloudrun.pro.env.yaml y en los
# workflows deploy-unaly-pro-*.yml).

gcp_project = "unaly-prod"
gcp_region  = "europe-west1"
# Los mismos que en apps/api/deploy/project.pro.env.
service_name        = "unaly-api"
artifact_repository = "unaly"

github_repository = "msalejandrojose/core"
github_branch     = "bodas-pro"
# Proyecto de GCP propio: pool y cuenta con los nombres por defecto.
github_wif_pool_id       = "github"
github_deploy_account_id = "github-deploy"

# Cloud SQL MySQL 8 (CLOUDSQL_INSTANCE de project.pro.env = unaly-prod:europe-west1:<esto>).
db_instance_name    = "unaly-pro"
db_tier             = "db-f1-micro"
db_disk_size_gb     = 10
db_retained_backups = 14

min_instances = 0
max_instances = 3

storage_bucket = "unaly-pro-archivos"

cloudflare_account_id = "626a57498855074bf118c6a2912ee847"
cloudflare_zone_name  = "unaly.example"
api_hostname          = "api.unaly.example"
# La zona es solo de Unaly pro: WAF, rate limiting y TLS de la zona, aquí.
manage_zone_rules = true

enforce_edge_origin = true

pages_sites = {
  backoffice = { project = "unaly-pro-backoffice", hostname = "admin.unaly.example" }
  app        = { project = "unaly-pro-app", hostname = "app.unaly.example" }
  web        = { project = "unaly-pro-web", hostname = "unaly.example" }
}
