# Valores NO secretos del entorno unaly-pro. Los tokens van por variables de
# entorno (CLOUDFLARE_API_TOKEN, AWS_* del backend, credenciales de gcloud).
#
# Pro ocupa los nombres limpios de ajly.online; dev, los unaly-dev*.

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

min_instances = 0
max_instances = 3

storage_bucket = "unaly-pro-archivos"

cloudflare_account_id = "626a57498855074bf118c6a2912ee847"
cloudflare_zone_name  = "ajly.online"
api_hostname          = "unaly-api.ajly.online"
# Zona compartida con Brío: sus rulesets (WAF, rate limiting) y ajustes TLS
# los gestiona brio-dev. Aquí solo Worker, DNS y dominios de Pages.
manage_zone_rules = false

enforce_edge_origin = true

pages_sites = {
  backoffice = { project = "unaly-pro-backoffice", hostname = "unaly-admin.ajly.online" }
  app        = { project = "unaly-pro-app", hostname = "unaly-app.ajly.online" }
  web        = { project = "unaly-pro-web", hostname = "unaly.ajly.online" }
}
