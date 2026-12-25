#!/usr/bin/env bash
#
# Levanta Unaly en local para una revisión de UX, con base de datos y puertos
# propios (no toca los de trabajo), y crea datos nuevos.
#
#   arrancar.sh          → arranca lo que falte y crea una boda de prueba nueva
#   arrancar.sh --parar  → para solo lo que arrancó este script
#
# Necesita MySQL en marcha (./run.sh) y `pnpm install` hecho.
#   UX_DB_URL  conexión; el usuario debe poder crear la base de datos.
#              En el MySQL de Docker: mysql://root:root@127.0.0.1:3306/core_ux
#   UX_DIR     registros y procesos (por defecto /tmp/unaly-ux)
#
set -euo pipefail

SCRIPTS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "${SCRIPTS}/../../../.." && pwd)"
DIR="${UX_DIR:-/tmp/unaly-ux}"
mkdir -p "${DIR}"

if [ "${1:-}" = "--parar" ]; then
  for f in "${DIR}"/*.pid; do
    [ -e "${f}" ] || continue
    pkill -P "$(cat "${f}")" 2>/dev/null || true
    kill "$(cat "${f}")" 2>/dev/null || true
    rm -f "${f}"
  done
  echo "Parado."
  exit 0
fi

API=http://localhost:3200
ADMIN=http://localhost:5274
APP=http://localhost:4500
WEB=http://localhost:4421

export DATABASE_URL="${UX_DB_URL:-mysql://core:core@127.0.0.1:3306/core_ux}"
# La API lee la conexión también por partes: se sacan de la misma URL.
eval "$(node -e '
  const u = new URL(process.env.DATABASE_URL);
  const q = (s) => `\x27${decodeURIComponent(s).replaceAll("\x27", "\x27\\\x27\x27")}\x27`;
  console.log(`export DB_HOST=${q(u.hostname)} DB_PORT=${q(u.port || "3306")} DB_USER=${q(u.username)} DB_PASSWORD=${q(u.password)} DB_NAME=${q(u.pathname.slice(1))}`);
')"

# Sin claves de correo ni de IA: nada sale de esta máquina.
export JWT_SECRET=solo-para-revisar-ux-en-local MAIL_API_KEY= OPENAI_API_KEY=

up() { curl -s -o /dev/null --max-time 2 "$1"; }

# start <nombre> <carpeta> <url> <orden...>
start() {
  local name="$1" dir="$2" url="$3"
  shift 3
  if [ -f "${DIR}/${name}.pid" ] && kill -0 "$(cat "${DIR}/${name}.pid")" 2>/dev/null; then return; fi
  if up "${url}"; then
    echo "✗ ${url} ya está ocupado por otro programa. Ciérralo y vuelve a intentarlo." >&2
    exit 1
  fi
  (cd "${ROOT}/${dir}" && exec "$@") >"${DIR}/${name}.log" 2>&1 &
  echo $! >"${DIR}/${name}.pid"
}

wait_for() {
  for _ in $(seq 60); do up "$1" && return; sleep 1; done
  echo "✗ $1 no responde. Mira los registros en ${DIR}" >&2
  exit 1
}

echo "→ Compilando la API y preparando ${DB_NAME}…"
(
  cd "${ROOT}"
  pnpm --filter "./packages/**" build
  pnpm --filter @core/api build
  cd apps/api
  pnpm exec prisma migrate deploy
  for s in seed-iam sync-api-sections seed-sections seed-agents seed-weddings; do node "dist/seeds/${s}.js"; done
) >"${DIR}/preparar.log" 2>&1 || { tail -20 "${DIR}/preparar.log" >&2; exit 1; }

start api apps/api "${API}/health" env \
  PORT=3200 THROTTLE_LIMIT=100000 CORS_ORIGINS= \
  RSVP_PUBLIC_URL="${WEB}/rsvp" MAGIC_LINK_APP_URL="${APP}/acceso" \
  MAGIC_LINK_BACKOFFICE_URL="${ADMIN}/acceso" node dist/main
start backoffice apps/backoffice "${ADMIN}" env VITE_API_URL="${API}" pnpm exec vite --port 5274 --strictPort
start app apps/mobile "${APP}" env VITE_API_URL="${API}" pnpm exec vite --port 4500 --strictPort
start web apps/web "${WEB}/rsvp" env PUBLIC_API_URL="${API}" pnpm exec astro dev --port 4421

wait_for "${API}/health"
wait_for "${ADMIN}"
wait_for "${APP}"
wait_for "${WEB}/rsvp"

echo "Backoffice ${ADMIN} · App ${APP} · Web ${WEB} · API ${API}"
API_URL="${API}" node "${SCRIPTS}/datos-prueba.mjs"
