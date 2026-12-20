# Stack de Unaly, entorno de PRODUCCIÓN (rama bodas-pro):
#   Cloud Run (API NestJS) + Cloud SQL MySQL + Cloudflare delante (Worker
#   proxy) + R2 (archivos) + tres frontends en Cloudflare Pages (backoffice,
#   app de los novios y web pública).
#
# A diferencia de unaly-dev, vive en su propio proyecto de GCP (unaly-prod):
# nada compartido con Brío ni con dev (cuentas, secretos, WIF, BBDD, bucket).
# Ver README.md.

locals {
  # Única fuente de las variables NO secretas de pro.
  api_env = {
    for k, v in yamldecode(file("${path.module}/../../../../apps/api/deploy/cloudrun.pro.env.yaml")) :
    k => tostring(v)
  }
}

# Secreto compartido Worker ↔ API (cabecera x-origin-auth).
resource "random_password" "edge_origin" {
  length  = 48
  special = false
}

module "db" {
  source = "../../modules/cloud-sql-mysql"

  project          = var.gcp_project
  region           = var.gcp_region
  instance_name    = var.db_instance_name
  tier             = var.db_tier
  disk_size_gb     = var.db_disk_size_gb
  retained_backups = var.db_retained_backups
  database_name    = "unaly"
  user_name        = "unaly"
  labels           = { app = "unaly", env = "pro" }
}

module "api" {
  source = "../../modules/cloud-run-api"

  project             = var.gcp_project
  region              = var.gcp_region
  service_name        = var.service_name
  artifact_repository = var.artifact_repository
  env_secret_name     = "${var.service_name}-env"

  env_vars = merge(local.api_env, {
    EDGE_ORIGIN_ENFORCE = tostring(var.enforce_edge_origin)
  })

  secret_env_var_names = ["EDGE_ORIGIN_SECRET"]
  secret_env_vars = {
    EDGE_ORIGIN_SECRET = random_password.edge_origin.result
  }

  cloudsql_instances = [module.db.connection_name]

  # Proyecto nuevo: Compute (para que exista la cuenta de Cloud Build), el
  # bucket de Cloud Build y sus permisos.
  extra_apis               = ["compute.googleapis.com"]
  create_cloudbuild_bucket = true
  grant_build_sa_roles     = true

  cpu           = "1"
  memory        = "512Mi"
  min_instances = var.min_instances
  max_instances = var.max_instances
  concurrency   = 40

  github_deploy = {
    repository = var.github_repository
    branch     = var.github_branch
  }
  github_deploy_account_id = var.github_deploy_account_id
  github_wif_pool_id       = var.github_wif_pool_id
}

module "edge" {
  source = "../../modules/cloudflare-edge"

  account_id         = var.cloudflare_account_id
  zone_name          = var.cloudflare_zone_name
  api_hostname       = var.api_hostname
  worker_name        = "${var.service_name}-pro-edge"
  origin_host        = module.api.service_host
  origin_auth_secret = random_password.edge_origin.result
  blocked_countries  = var.blocked_countries
  manage_zone_rules  = var.manage_zone_rules
}

# Fotos y documentos de las bodas (privado: la API firma el acceso).
resource "cloudflare_r2_bucket" "storage" {
  account_id = var.cloudflare_account_id
  name       = var.storage_bucket
  location   = "weur"

  lifecycle {
    prevent_destroy = true
    ignore_changes  = [location, storage_class]
  }
}

module "pages" {
  source = "../../modules/cloudflare-pages"

  account_id        = var.cloudflare_account_id
  zone_name         = var.cloudflare_zone_name
  production_branch = var.github_branch
  sites             = var.pages_sites
}
