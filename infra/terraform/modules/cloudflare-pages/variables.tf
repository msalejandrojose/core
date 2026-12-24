variable "account_id" {
  type = string
}

variable "zone_name" {
  description = "Zona de Cloudflare de los dominios propios (solo si algún sitio lleva hostname)."
  type        = string
  default     = null
}

variable "production_branch" {
  description = "Rama de producción de los proyectos (la que pasa wrangler con --branch)."
  type        = string
}

variable "sites" {
  description = <<-EOT
    Un proyecto de Pages por frontend. `project` es también el subdominio
    <project>.pages.dev (si está cogido, Cloudflare le añade un sufijo: mira el
    output). `hostname`, opcional, un solo nivel bajo la zona.
  EOT
  type = map(object({
    project  = string
    hostname = optional(string)
  }))
}
