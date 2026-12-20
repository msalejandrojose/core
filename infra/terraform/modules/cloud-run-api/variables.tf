variable "project" {
  description = "ID del proyecto de GCP."
  type        = string
}

variable "region" {
  description = "Región de Cloud Run y Artifact Registry."
  type        = string
}

variable "service_name" {
  description = "Nombre del servicio de Cloud Run (también de la cuenta de servicio de runtime)."
  type        = string
}

variable "artifact_repository" {
  description = "Repositorio Docker de Artifact Registry."
  type        = string
}

variable "env_secret_name" {
  description = "Secreto de Secret Manager con el .env que se monta en /secrets/.env. Terraform crea el contenedor; las versiones (los valores) se suben con deploy.sh secrets."
  type        = string
}

variable "env_vars" {
  description = "Variables de entorno NO secretas (cloudrun.env.yaml)."
  type        = map(string)
  default     = {}
}

variable "secret_env_vars" {
  description = "Variables de entorno que salen de secretos gestionados aquí: nombre de la variable => valor. Cada una se guarda en su propio secreto."
  type        = map(string)
  default     = {}
  sensitive   = true
}

variable "secret_env_var_names" {
  description = "Nombres (no sensibles) de las claves de secret_env_vars, para poder iterar."
  type        = list(string)
  default     = []
}

variable "cpu" {
  type    = string
  default = "1"
}

variable "memory" {
  type    = string
  default = "512Mi"
}

variable "min_instances" {
  type    = number
  default = 0
}

variable "max_instances" {
  type    = number
  default = 1
}

variable "concurrency" {
  type    = number
  default = 40
}

variable "request_timeout" {
  type    = string
  default = "120s"
}

variable "bootstrap_image" {
  description = "Imagen solo para crear el servicio/job la primera vez. Después la cambia deploy.sh (Terraform ignora la imagen)."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

variable "github_deploy" {
  description = "Despliegue sin claves desde GitHub Actions (Workload Identity Federation). null = no gestionar."
  type = object({
    repository = string # owner/repo
    branch     = string
  })
  default = null
}

# El pool y la cuenta de despliegue tienen nombre fijo por proyecto de GCP y el
# proveedor solo acepta UNA rama. Si otro proyecto de Core ya los usa en el mismo
# proyecto de GCP (p. ej. Brío en core-502518 con brio-dev), el segundo usa
# nombres propios y sus propios secretos del repo.
variable "github_deploy_account_id" {
  description = "Cuenta de servicio con la que despliega GitHub Actions."
  type        = string
  default     = "github-deploy"
}

variable "github_wif_pool_id" {
  description = "Pool de Workload Identity Federation de GitHub (4-32 caracteres)."
  type        = string
  default     = "github"
}

variable "cloudsql_instances" {
  description = "Conexiones de Cloud SQL (<proyecto>:<región>:<instancia>) que montan el servicio y el job de migraciones en /cloudsql."
  type        = list(string)
  default     = []
}

variable "create_cloudbuild_bucket" {
  description = "Crear el bucket <proyecto>_cloudbuild (proyecto de GCP nuevo, donde aún no ha corrido ningún build)."
  type        = bool
  default     = false
}

variable "grant_build_sa_roles" {
  description = "Dar a la cuenta de Compute por defecto (la de Cloud Build) los permisos para construir y subir imágenes."
  type        = bool
  default     = false
}

variable "extra_apis" {
  description = "APIs de GCP que activar además de las del módulo (p. ej. compute.googleapis.com en un proyecto nuevo, para que exista la cuenta con la que corre Cloud Build)."
  type        = list(string)
  default     = []
}
