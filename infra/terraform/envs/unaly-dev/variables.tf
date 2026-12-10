variable "gcp_project" {
  type = string
}

variable "gcp_region" {
  type = string
}

variable "service_name" {
  description = "Servicio de Cloud Run de la API."
  type        = string
}

variable "artifact_repository" {
  description = "Repositorio de Artifact Registry con las imágenes (deploy.sh usa el servicio sin -api)."
  type        = string
}

variable "github_repository" {
  type = string
}

variable "github_branch" {
  description = "Rama desde la que GitHub Actions puede desplegar."
  type        = string
}

variable "cloudflare_account_id" {
  type = string
}

variable "cloudflare_zone_name" {
  description = "Dominio (zona) en Cloudflare, p. ej. example.com."
  type        = string
}

variable "api_hostname" {
  description = "Hostname público de la API, p. ej. unaly-api.example.com (un solo nivel: Universal SSL no cubre sub-subdominios)."
  type        = string
}

variable "storage_bucket" {
  description = "Bucket de R2 con las fotos y archivos."
  type        = string
}

variable "enforce_edge_origin" {
  description = <<-EOT
    true = la API rechaza (403) lo que no llegue a través de Cloudflare.
    Actívalo SOLO cuando la app móvil y el resto de clientes usen ya
    api_hostname en vez de la URL *.run.app.
  EOT
  type        = bool
  default     = false
}

variable "blocked_countries" {
  type    = list(string)
  default = []
}

variable "manage_zone_rules" {
  description = "false: la zona ya la gestiona otro entorno (brio-dev en ajly.online)."
  type        = bool
  default     = true
}

variable "github_deploy_account_id" {
  description = "Cuenta de servicio con la que despliega GitHub Actions."
  type        = string
  default     = "github-deploy"
}

variable "github_wif_pool_id" {
  description = "Pool de Workload Identity Federation de GitHub."
  type        = string
  default     = "github"
}

variable "pages_sites" {
  description = "Frontends en Cloudflare Pages: proyecto y dominio propio (opcional)."
  type = map(object({
    project  = string
    hostname = optional(string)
  }))
  default = {}
}
