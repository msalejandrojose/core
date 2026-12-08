#!/bin/sh
# Entrypoint para Cloud Run: descarga el .enc.env, lo descifra con KMS (vía sops)
# y arranca el proceso real con las variables ya en el entorno.
#
# SECRETS_PATH (variable NO secreta) puede ser:
#   gs://bucket/servicio/entorno.enc.env  -> se descarga con la cuenta de servicio
#                                            de Cloud Run (servidor de metadatos)
#   /ruta/local/entorno.enc.env           -> p. ej. bucket montado como volumen
#
# Requiere en la imagen: /bin/sh, curl, ca-certificates y sops.
set -eu

if [ -z "${SECRETS_PATH:-}" ]; then
  echo "entrypoint: SECRETS_PATH no definido, arrancando sin secretos" >&2
  exec "$@"
fi

case "$SECRETS_PATH" in
  gs://*)
    rest=${SECRETS_PATH#gs://}
    bucket=${rest%%/*}
    object=${rest#*/}
    object_enc=$(printf '%s' "$object" | sed 's|/|%2F|g')

    token=$(curl -fsS -H 'Metadata-Flavor: Google' \
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token' |
      sed -n 's/.*"access_token" *: *"\([^"]*\)".*/\1/p')
    [ -n "$token" ] || { echo "entrypoint: no se pudo obtener token del servidor de metadatos" >&2; exit 1; }

    dir=$(mktemp -d)
    file="$dir/secrets.enc.env"   # la extensión .env hace que sops lo trate como dotenv
    curl -fsS -H "Authorization: Bearer $token" -o "$file" \
      "https://storage.googleapis.com/storage/v1/b/$bucket/o/$object_enc?alt=media" || {
      echo "entrypoint: no se pudo descargar $SECRETS_PATH" >&2; exit 1; }
    ;;
  *)
    file=$SECRETS_PATH
    ;;
esac

# sops exec-env ejecuta el comando con /bin/sh -c, así que reconstruimos "$@"
# con comillas seguras. --same-process reemplaza el proceso (PID 1 = tu app),
# así las señales de Cloud Run (SIGTERM) llegan directamente a ella.
cmd="exec"
for arg in "$@"; do
  cmd="$cmd '$(printf '%s' "$arg" | sed "s/'/'\\\\''/g")'"
done

exec sops exec-env --same-process "$file" "$cmd"
