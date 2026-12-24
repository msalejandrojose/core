# Valores NO secretos del entorno unaly-dev. Los tokens van por variables de
# entorno (CLOUDFLARE_API_TOKEN, AWS_* del backend, credenciales de gcloud),
# nunca aquí.

gcp_project = "core-502518"
gcp_region  = "europe-west1"
# Los mismos que en apps/api/deploy/project.env.
service_name        = "unaly-api"
artifact_repository = "unaly"

github_repository = "msalejandrojose/core"
github_branch     = "bodas-dev"
# Brío ya usa el pool `github` y la cuenta `github-deploy` en core-502518
# (limitados a brio-dev): Unaly lleva los suyos.
github_wif_pool_id       = "github-unaly"
github_deploy_account_id = "unaly-deploy"

storage_bucket = "unaly-archivos"

# Dominio de pruebas compartido con Brío. Para pasar a un dominio propio de
# Unaly: cambiar la zona y los hostnames de aquí, y entonces manage_zone_rules = true.
cloudflare_zone_name = "ajly.online"
# Un solo nivel bajo la zona (Universal SSL no cubre *.unaly-dev.ajly.online).
api_hostname = "unaly-dev-api.ajly.online"
# Los rulesets y ajustes de ajly.online los gestiona brio-dev.
manage_zone_rules = false

# dash.cloudflare.com → ajly.online → Información general → API → Account ID.
cloudflare_account_id = "626a57498855074bf118c6a2912ee847"

# Todos los clientes de Unaly nacen usando api_hostname: la URL *.run.app
# responde 403 (salvo /health).
enforce_edge_origin = true

pages_sites = {
  backoffice = { project = "unaly-backoffice", hostname = "unaly-dev-admin.ajly.online" }
  app        = { project = "unaly-app", hostname = "unaly-dev-app.ajly.online" }
  web        = { project = "unaly-web", hostname = "unaly-dev.ajly.online" }
}
