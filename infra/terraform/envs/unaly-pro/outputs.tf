output "api_url" {
  description = "URL pública de la API (Cloudflare)."
  value       = module.edge.api_url
}

output "cloud_run_url" {
  value = module.api.service_url
}

output "github_wif_provider" {
  description = "Secreto UNALY_PRO_GCP_WIF_PROVIDER del repo."
  value       = module.api.github_wif_provider
}

output "github_deploy_service_account" {
  description = "Secreto UNALY_PRO_GCP_DEPLOY_SA del repo."
  value       = module.api.github_deploy_service_account
}

output "cloudsql_connection_name" {
  description = "CLOUDSQL_INSTANCE de project.pro.env y argumento de cloud-sql-proxy."
  value       = module.db.connection_name
}

output "db_socket_path" {
  description = "DB_SOCKET_PATH del .env de pro."
  value       = module.db.socket_path
}

output "db_password" {
  description = "Contraseña del usuario `unaly` (DB_PASSWORD y DATABASE_URL). terraform output -raw db_password"
  value       = module.db.password
  sensitive   = true
}

output "frontend_urls" {
  value = module.pages.urls
}

output "pages_dev" {
  value = module.pages.pages_dev
}
