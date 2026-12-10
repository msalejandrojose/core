output "urls" {
  description = "URL pública de cada frontend (dominio propio si lo tiene; si no, *.pages.dev)."
  value = {
    for k, s in var.sites : k => "https://${s.hostname != null ? s.hostname : cloudflare_pages_project.site[k].subdomain}"
  }
}

output "pages_dev" {
  description = "Subdominio *.pages.dev real de cada proyecto."
  value       = { for k, p in cloudflare_pages_project.site : k => p.subdomain }
}
