-- Migración de prueba: no cambia el esquema ni los datos.
-- Sirve para comprobar que el job brio-api-migrate conecta con DATABASE_URL
-- leída del fichero cifrado del bucket (SECRETS_PATH + sops), no de Secret Manager.
SELECT 1;
