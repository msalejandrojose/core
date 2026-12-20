variable "gcp_project" {
  description = "Proyecto de GCP de producción (se crea a mano, con facturación; ver README)."
  type        = string
}

variable "gcp_region" {
  type = string
}

variable "service_name" {
  type = string
}

variable "artifact_repository" {
  type = string
}

variable "github_repository" {
  type = string
}

variable "github_branch" {
  description = "Única rama desde la que GitHub Actions puede desplegar en pro."
  type        = string
}

variable "github_deploy_account_id" {
  type    = string
  default = "github-deploy"
}

variable "github_wif_pool_id" {
  type    = string
  default = "github"
}

variable "db_instance_name" {
  type = string
}

variable "db_tier" {
  type    = string
  default = "db-f1-micro"
}

variable "db_disk_size_gb" {
  type    = number
  default = 10
}

variable "db_retained_backups" {
  type    = number
  default = 14
}

variable "min_instances" {
  description = "1 = sin arranques en frío (cuesta ~ una instancia encendida siempre)."
  type        = number
  default     = 0
}

variable "max_instances" {
  type    = number
  default = 3
}

variable "cloudflare_account_id" {
  type = string
}

variable "cloudflare_zone_name" {
  type = string
}

variable "api_hostname" {
  type = string
}

variable "storage_bucket" {
  type = string
}

variable "enforce_edge_origin" {
  type    = bool
  default = true
}

variable "blocked_countries" {
  type    = list(string)
  default = []
}

variable "manage_zone_rules" {
  description = "true si la zona es solo de Unaly pro (WAF, rate limiting y ajustes TLS de la zona)."
  type        = bool
  default     = true
}

variable "pages_sites" {
  type = map(object({
    project  = string
    hostname = optional(string)
  }))
  default = {}
}
