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

output "frontend_urls" {
  value = module.pages.urls
}

output "pages_dev" {
  value = module.pages.pages_dev
}
