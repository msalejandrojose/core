# Base de datos MySQL gestionada (Cloud SQL) para la API en Cloud Run.
#
# - Sin redes autorizadas: solo se entra con el conector de Cloud SQL (Cloud Run
#   monta el socket en /cloudsql, y en local `cloud-sql-proxy`), que cifra y
#   autentica con IAM. Así no hace falta IP privada ni VPC.
# - Copias diarias y binlog para recuperar a un punto en el tiempo.
# - deletion_protection doble (GCP y Terraform): un `destroy` no la borra.

resource "google_project_service" "sqladmin" {
  project            = var.project
  service            = "sqladmin.googleapis.com"
  disable_on_destroy = false
}

resource "google_sql_database_instance" "this" {
  project             = var.project
  region              = var.region
  name                = var.instance_name
  database_version    = var.database_version
  deletion_protection = true

  settings {
    edition           = "ENTERPRISE"
    tier              = var.tier
    availability_type = var.high_availability ? "REGIONAL" : "ZONAL"
    disk_type         = "PD_SSD"
    disk_size         = var.disk_size_gb
    disk_autoresize   = true

    deletion_protection_enabled = true

    backup_configuration {
      enabled                        = true
      binary_log_enabled             = true
      start_time                     = "02:00" # UTC
      transaction_log_retention_days = 7
      backup_retention_settings {
        retained_backups = var.retained_backups
      }
    }

    ip_configuration {
      ipv4_enabled = true
      # Solo conexiones por el conector (socket de Cloud Run o cloud-sql-proxy).
      ssl_mode                                      = "TRUSTED_CLIENT_CERTIFICATE_REQUIRED"
      enable_private_path_for_google_cloud_services = false
    }

    maintenance_window {
      day          = 1 # lunes
      hour         = 3 # UTC
      update_track = "stable"
    }

    database_flags {
      name  = "character_set_server"
      value = "utf8mb4"
    }

    insights_config {
      query_insights_enabled = true
    }

    user_labels = var.labels
  }

  depends_on = [google_project_service.sqladmin]
}

resource "google_sql_database" "app" {
  project   = var.project
  instance  = google_sql_database_instance.this.name
  name      = var.database_name
  charset   = "utf8mb4"
  collation = "utf8mb4_unicode_ci"
}

resource "random_password" "app" {
  length  = 32
  special = false
}

# Usuario de la API. La contraseña sale en el output `db_password` (sensible)
# para meterla en el .env del secreto; Terraform la guarda en el estado.
resource "google_sql_user" "app" {
  project  = var.project
  instance = google_sql_database_instance.this.name
  name     = var.user_name
  password = random_password.app.result
  host     = "%"
}
