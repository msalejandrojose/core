output "connection_name" {
  description = "<proyecto>:<región>:<instancia>: para Cloud Run (cloudsql_instances) y cloud-sql-proxy."
  value       = google_sql_database_instance.this.connection_name
}

output "socket_path" {
  description = "DB_SOCKET_PATH dentro de Cloud Run."
  value       = "/cloudsql/${google_sql_database_instance.this.connection_name}"
}

output "database_name" {
  value = google_sql_database.app.name
}

output "user_name" {
  value = google_sql_user.app.name
}

output "password" {
  value     = random_password.app.result
  sensitive = true
}
