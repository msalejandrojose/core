variable "project" {
  type = string
}

variable "region" {
  type = string
}

variable "instance_name" {
  type = string
}

variable "database_version" {
  type    = string
  default = "MYSQL_8_0"
}

variable "tier" {
  description = "Tamaño de la máquina: db-f1-micro (compartida, la más barata), db-g1-small, db-custom-1-3840…"
  type        = string
  default     = "db-f1-micro"
}

variable "high_availability" {
  description = "Réplica en otra zona con conmutación automática (duplica el coste)."
  type        = bool
  default     = false
}

variable "disk_size_gb" {
  type    = number
  default = 10
}

variable "retained_backups" {
  type    = number
  default = 14
}

variable "database_name" {
  type = string
}

variable "user_name" {
  type = string
}

variable "labels" {
  type    = map(string)
  default = {}
}
