# Frontends estáticos en Cloudflare Pages (Direct Upload): el proyecto de Pages
# y, si se pide, su dominio propio en la zona (registro CNAME + dominio de Pages,
# que emite el certificado). El contenido lo sube GitHub Actions con
# `wrangler pages deploy` (workflows deploy-backoffice.yml, deploy-web.yml,
# deploy-mobile-web.yml); aquí no hay build.

data "cloudflare_zone" "this" {
  count = length([for s in var.sites : s if s.hostname != null]) > 0 ? 1 : 0

  filter = {
    name = var.zone_name
  }
}

resource "cloudflare_pages_project" "site" {
  for_each = var.sites

  account_id        = var.account_id
  name              = each.value.project
  production_branch = var.production_branch

  lifecycle {
    # Los despliegues y su configuración los cambia wrangler; Terraform solo
    # se ocupa de que el proyecto exista.
    ignore_changes = [build_config, deployment_configs, source]
  }
}

resource "cloudflare_dns_record" "site" {
  for_each = { for k, s in var.sites : k => s if s.hostname != null }

  zone_id = data.cloudflare_zone.this[0].zone_id
  name    = each.value.hostname
  type    = "CNAME"
  content = cloudflare_pages_project.site[each.key].subdomain
  proxied = true
  ttl     = 1
  comment = "Cloudflare Pages ${each.value.project} (Terraform)"
}

resource "cloudflare_pages_domain" "site" {
  for_each = { for k, s in var.sites : k => s if s.hostname != null }

  account_id   = var.account_id
  project_name = cloudflare_pages_project.site[each.key].name
  name         = each.value.hostname

  depends_on = [cloudflare_dns_record.site]
}
