#!/usr/bin/env bash
# Despliega la API del proyecto en Cloud Run.
#
# La configuración del proyecto (proyecto de GCP, servicio, seeds…) sale de
# apps/api/deploy/project.env y la de Cloud Run de cloudrun.env.yaml: cada rama
# de proyecto commitea los suyos a partir de los .example (ver deploy/README.md).
#
#   apps/api/deploy/deploy.sh            # sube el secreto, construye, migra y despliega
#   apps/api/deploy/deploy.sh ci         # construye, migra y despliega (GitHub Actions: el secreto ya está en Secret Manager)
#   apps/api/deploy/deploy.sh build      # base de dependencias (si han cambiado) + compilar + imagen (GitHub Actions, en paralelo con los tests)
#   apps/api/deploy/deploy.sh release    # migra y siembra (si hace falta) y despliega la imagen ya construida de este commit
#   apps/api/deploy/deploy.sh migrate    # construye y aplica las migraciones pendientes, sin desplegar
#   apps/api/deploy/deploy.sh secrets    # sube apps/api/.env.cloudrun como nueva versión del secreto y redespliega
#   DEPLOY_ENV=pro apps/api/deploy/deploy.sh …   # lo mismo contra otro entorno (project.pro.env, cloudrun.pro.env.yaml, .env.cloudrun.pro)
#   apps/api/deploy/deploy.sh seed       # ejecuta los seeds (catálogo, IAM, agentes) contra la BBDD de producción (a mano, siempre)
#
# FORCE_DEPS=1 reconstruye la base de dependencias aunque ya exista (p. ej. para
# coger una versión nueva de Node 24 Alpine).
#
# Las migraciones (`prisma migrate deploy`) corren en el job de Cloud Run
# `<servicio>-migrate` (la misma imagen que el servicio, con otro comando) justo
# antes de desplegar: si fallan, el despliegue se
# para y sigue sirviendo la versión anterior. En `ci` y `release` el job solo se
# ejecuta si cambia apps/api/prisma/migrations/ entre el commit desplegado (el
# de la etiqueta de la imagen que sirve Cloud Run) y este; si no se puede saber,
# se ejecuta. FORCE_MIGRATE=1 lo ejecuta siempre.
#
# Los seeds (catálogo de ejercicios, IAM, secciones, agentes) corren igual, en el
# job `<servicio>-seed`, justo después de migrar y antes de desplegar: solo si
# cambian los seeds (apps/api/src/seeds/) o los controllers (las secciones de la
# API salen de sus @RequiresPermission) entre el commit desplegado y este. Si el
# seed falla, el despliegue se para y la próxima vez se vuelve a intentar (por
# eso va antes de desplegar: el commit desplegado no avanza). Son idempotentes.
# FORCE_SEED=1 lo ejecuta siempre.
#
# Requiere gcloud con sesión iniciada. Ver deploy/README.md.
set -euo pipefail

# Configuración del proyecto. Lo que ya venga en el entorno manda sobre el
# fichero (project.env usa `: "${VAR:=valor}"`).
#
# Varios entornos en la misma rama (p. ej. dev y pro): DEPLOY_ENV=pro lee antes
# project.pro.env, que manda sobre project.env, y toma las variables de Cloud
# Run de cloudrun.pro.env.yaml y los secretos de apps/api/.env.cloudrun.pro.
DEPLOY_DIR="$(cd "$(dirname "$0")" && pwd)"
ENV_SUFFIX="${DEPLOY_ENV:+.${DEPLOY_ENV}}"
if [ -n "${DEPLOY_ENV:-}" ] && [ ! -f "$DEPLOY_DIR/project${ENV_SUFFIX}.env" ]; then
  echo "✖ DEPLOY_ENV=${DEPLOY_ENV} pero no existe deploy/project${ENV_SUFFIX}.env" >&2; exit 1
fi
for f in "$DEPLOY_DIR/project${ENV_SUFFIX}.env" "$DEPLOY_DIR/project.env"; do
  if [ -f "$f" ]; then
    # shellcheck source=/dev/null
    . "$f"
  fi
done
PROJECT="${PROJECT:?Falta PROJECT (proyecto de GCP): copia deploy/project.env.example a deploy/project.env}"
REGION="${REGION:-europe-west1}"
SERVICE="${SERVICE:?Falta SERVICE (nombre del servicio de Cloud Run, p. ej. miapp-api): ver deploy/project.env.example}"
REPO="${REPO:-${SERVICE%-api}}"
SECRET="${SECRET:-${SERVICE}-env}"
# Nombre visible de la cuenta de servicio del runtime.
DISPLAY_NAME="${DISPLAY_NAME:-${SERVICE} (Cloud Run)}"
# Seeds que corren en el job `<servicio>-seed`, en orden (dist/seeds/<nombre>.js).
# Los del proyecto se añaden con EXTRA_SEEDS (p. ej. "seed-miapp").
SEEDS="${SEEDS:-seed-iam sync-api-sections seed-sections} ${EXTRA_SEEDS:-} seed-agents"
SA="${SERVICE}@${PROJECT}.iam.gserviceaccount.com"
# Instancia de Cloud SQL (<proyecto>:<región>:<instancia>) que montan los jobs
# en /cloudsql. Vacío = la BBDD va por red (TiDB…).
CLOUDSQL_INSTANCE="${CLOUDSQL_INSTANCE:-}"
CLOUDSQL_FLAGS=()
if [ -n "$CLOUDSQL_INSTANCE" ]; then CLOUDSQL_FLAGS=(--set-cloudsql-instances "$CLOUDSQL_INSTANCE"); fi

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
API="$ROOT/apps/api"
CLOUDRUN_ENV_FILE="$API/deploy/cloudrun${ENV_SUFFIX}.env.yaml"
SECRETS_FILE="$API/.env.cloudrun${ENV_SUFFIX}"
# IMAGE_TAG lo fija el workflow para que el job de build y el de release usen la
# misma etiqueta (git puede alargar el hash corto si el historial es completo).
TAG="${IMAGE_TAG:-$(git -C "$ROOT" rev-parse --short HEAD)}"
IMAGE="${REGION}-docker.pkg.dev/${PROJECT}/${REPO}/api:${TAG}"
MIGRATIONS="apps/api/prisma/migrations"
# Lo que, si cambia, obliga a volver a sembrar: los seeds y los controllers
# (`sync-api-sections` lee sus @RequiresPermission).
SEED_PATHS=("apps/api/src/seeds" ":(glob)apps/api/src/**/*.controller.ts")
REGISTRY="${REGION}-docker.pkg.dev/${PROJECT}/${REPO}"

# Base de dependencias (etapa `deps` del Dockerfile): api-deps:<huella>. La
# huella sale del contenido de todo lo que define las dependencias; si no cambia,
# la base ya existe y no se instala nada. Tiene que coincidir con lo que copia la
# etapa `deps-install` del Dockerfile (por eso el propio Dockerfile entra).
DEPS_INPUTS=(pnpm-workspace.yaml pnpm-lock.yaml package.json apps/api/package.json packages patches apps/api/Dockerfile)
deps_hash() {
  local sum=(sha256sum) files
  command -v sha256sum >/dev/null || sum=(shasum -a 256)   # macOS
  files="$(git -C "$ROOT" ls-files -- "${DEPS_INPUTS[@]}" | wc -l)"
  if [ "$files" -lt 5 ]; then echo "✖ No encuentro los ficheros de las dependencias (${files})." >&2; return 1; fi
  (cd "$ROOT" && git ls-files -z -- "${DEPS_INPUTS[@]}" | xargs -0 "${sum[@]}" | "${sum[@]}" | cut -c1-16)
}
DEPS_TAG="${DEPS_TAG:-$(deps_hash)}"
DEPS_IMAGE="${REGISTRY}/api-deps:${DEPS_TAG}"
# El job de migraciones usa la misma imagen que el servicio con este comando.
# Terraform (infra/terraform/modules/cloud-run-api) declara lo mismo: se pasa
# también aquí para que funcione aunque aún no se haya aplicado.
MIGRATE_CMD=(--command /app/node_modules/.bin/prisma --args migrate,deploy)
G=(gcloud --project "$PROJECT" --quiet)

ensure_base() {
  "${G[@]}" artifacts repositories describe "$REPO" --location "$REGION" >/dev/null 2>&1 ||
    "${G[@]}" artifacts repositories create "$REPO" --location "$REGION" --repository-format docker
  "${G[@]}" iam service-accounts describe "$SA" >/dev/null 2>&1 ||
    "${G[@]}" iam service-accounts create "$SERVICE" --display-name "$DISPLAY_NAME"
}

push_secret() {
  [ -f "$SECRETS_FILE" ] || { echo "Falta $SECRETS_FILE"; exit 1; }
  if "${G[@]}" secrets describe "$SECRET" >/dev/null 2>&1; then
    "${G[@]}" secrets versions add "$SECRET" --data-file "$SECRETS_FILE"
  else
    "${G[@]}" secrets create "$SECRET" --replication-policy automatic --data-file "$SECRETS_FILE"
  fi
  "${G[@]}" secrets add-iam-policy-binding "$SECRET" \
    --member "serviceAccount:$SA" --role roles/secretmanager.secretAccessor >/dev/null
}

# 1) La base de dependencias, solo si no existe ya la de esta huella
#    (FORCE_DEPS=1 la reconstruye igualmente, p. ej. para coger un Node nuevo).
build_deps() {
  if [ "${FORCE_DEPS:-}" != 1 ] && "${G[@]}" artifacts docker images describe "$DEPS_IMAGE" >/dev/null 2>&1; then
    echo "› Dependencias sin cambios: se reutiliza api-deps:$DEPS_TAG."
    return
  fi
  echo "› Dependencias nuevas o forzadas: se construye api-deps:$DEPS_TAG."
  "${G[@]}" builds submit "$ROOT" --region "$REGION" \
    --config "$API/deploy/cloudbuild-deps.yaml" --substitutions "_DEPS_IMAGE=$DEPS_IMAGE"
}

# 2) El código, compilado aquí (en GitHub Actions, el runner; en el Mac, el Mac).
#    `prebuild` genera el cliente de Prisma, que no lleva motor nativo, así que
#    da igual dónde se compile.
compile_api() {
  echo "› Compilando la API…"
  [ -d "$ROOT/node_modules" ] || (cd "$ROOT" && pnpm install --frozen-lockfile --filter @core/api...)
  (cd "$ROOT" && pnpm --filter @core/api... build)
}

# 3) La imagen: base + dist/ + prisma/, con un contexto mínimo.
build_app() {
  local ctx
  ctx="$(mktemp -d)"
  cp "$API/deploy/Dockerfile.app" "$ctx/Dockerfile"
  cp -R "$API/dist" "$ctx/dist"
  cp -R "$API/prisma" "$ctx/prisma"
  cp "$API/prisma.config.ts" "$ctx/prisma.config.ts"
  echo "› Imagen $IMAGE sobre api-deps:$DEPS_TAG."
  "${G[@]}" builds submit "$ctx" --region "$REGION" \
    --config "$API/deploy/cloudbuild.yaml" --substitutions "_IMAGE=$IMAGE,_DEPS_IMAGE=$DEPS_IMAGE"
  rm -rf "$ctx"
}

build() { build_deps; compile_api; build_app; }

# Aplica las migraciones pendientes con la imagen de este commit.
# Si el job ya existe (lo gestiona Terraform) solo se cambia la imagen; la
# primera vez se crea con toda su configuración.
migrate() {
  if "${G[@]}" run jobs describe "${SERVICE}-migrate" --region "$REGION" >/dev/null 2>&1; then
    "${G[@]}" run jobs update "${SERVICE}-migrate" --region "$REGION" --image "$IMAGE" "${MIGRATE_CMD[@]}"
  else
    "${G[@]}" run jobs deploy "${SERVICE}-migrate" --region "$REGION" --image "$IMAGE" "${MIGRATE_CMD[@]}" \
      --service-account "$SA" \
      --set-secrets "/secrets/.env=${SECRET}:latest" \
      ${CLOUDSQL_FLAGS[@]+"${CLOUDSQL_FLAGS[@]}"} \
      --max-retries 0 --task-timeout 600
  fi
  "${G[@]}" run jobs execute "${SERVICE}-migrate" --region "$REGION" --wait
}

current_image() {
  "${G[@]}" run services describe "$SERVICE" --region "$REGION" --format 'value(spec.template.spec.containers[0].image)'
}

# ¿Hay migraciones nuevas desde lo que está desplegado? Ante la duda, sí.
needs_migrate() {
  if [ "${FORCE_MIGRATE:-}" = 1 ]; then echo "› Migraciones: forzadas (FORCE_MIGRATE=1)."; return 0; fi
  local image deployed
  image="$(current_image 2>/dev/null || true)"
  deployed="${image##*/api:}"
  if [ -z "$image" ] || [ "$deployed" = "$image" ]; then
    echo "› Migraciones: no sé qué commit está desplegado ($image), se ejecutan."; return 0
  fi
  if ! git -C "$ROOT" cat-file -e "${deployed}^{commit}" 2>/dev/null; then
    echo "› Migraciones: el commit desplegado ($deployed) no está en el historial, se ejecutan."; return 0
  fi
  if git -C "$ROOT" diff --quiet "$deployed" HEAD -- "$MIGRATIONS"; then
    echo "› Migraciones: ninguna nueva desde $deployed, no se ejecuta el job."; return 1
  fi
  echo "› Migraciones nuevas desde $deployed:"
  git -C "$ROOT" diff --name-only --diff-filter=A "$deployed" HEAD -- "$MIGRATIONS" | sed 's/^/    /'
  return 0
}

# Como migrate, pero sin ejecutar el job si no hay migraciones nuevas. El job se
# apunta igualmente a la imagen nueva: así se puede relanzar a mano y la
# limpieza de Artifact Registry puede borrar las anteriores.
migrate_if_needed() {
  if needs_migrate; then
    migrate
  elif "${G[@]}" run jobs describe "${SERVICE}-migrate" --region "$REGION" >/dev/null 2>&1; then
    "${G[@]}" run jobs update "${SERVICE}-migrate" --region "$REGION" --image "$IMAGE" "${MIGRATE_CMD[@]}"
  else
    migrate
  fi
}

# Si el servicio ya existe, su configuración (variables, secretos, CPU,
# escalado…) la gestiona Terraform (infra/terraform/envs/<proyecto>-<entorno>) y aquí solo
# se cambia la imagen: un `gcloud run deploy` completo borraría las variables
# que añade Terraform (p. ej. EDGE_ORIGIN_SECRET). La primera vez se crea con
# la configuración de siempre.
deploy() {
  local image="$1"; shift
  if "${G[@]}" run services describe "$SERVICE" --region "$REGION" >/dev/null 2>&1; then
    "${G[@]}" run services update "$SERVICE" --region "$REGION" --image "$image" "$@"
    return
  fi
  "${G[@]}" run deploy "$SERVICE" --region "$REGION" --image "$image" \
    --service-account "$SA" \
    --env-vars-file "$CLOUDRUN_ENV_FILE" \
    --set-secrets "/secrets/.env=${SECRET}:latest" \
    ${CLOUDSQL_FLAGS[@]+"${CLOUDSQL_FLAGS[@]}"} \
    --allow-unauthenticated \
    --cpu 1 --memory 512Mi --cpu-boost \
    --min-instances 0 --max-instances 1 \
    --concurrency 40 --timeout 120
}

# Tras un despliegue correcto deja en Artifact Registry solo la imagen que sirve
# Cloud Run y la base sobre la que está montada (volver atrás = revertir en git
# y desplegar). Si algo falla antes
# (tests, build, migración o despliegue) no se llega aquí y no se borra nada; las
# imágenes de builds que no llegaron a desplegarse se borran en el siguiente
# despliegue correcto. También borra las `api-migrate` de antes de la imagen única.
# Borra todas las versiones de <paquete> menos la de <imagen>. Si no sabe el
# digest de <imagen>, no borra nada.
prune_package() {
  local pkg="$1" image="$2" keep d
  keep="$("${G[@]}" artifacts docker images describe "$image" --format 'value(image_summary.digest)' 2>/dev/null || true)"
  if [[ "$keep" != sha256:* ]]; then
    echo "› Limpieza: no sé el digest de $image; no se borra nada de $pkg."; return 1
  fi
  echo "› Limpieza: de $pkg se queda ${image##*/} (${keep:0:19}…)."
  while read -r d; do
    if [ -z "$d" ] || [ "$d" = "$keep" ]; then continue; fi
    echo "    borrando $pkg@$d"
    "${G[@]}" artifacts docker images delete "$REGISTRY/$pkg@$d" --delete-tags >/dev/null || return 1
  done < <("${G[@]}" artifacts docker images list "$REGISTRY/$pkg" --format 'value(version)')
}

prune_images() {
  local live
  live="$(current_image)"
  if [ "$live" != "$IMAGE" ]; then
    echo "› Limpieza: Cloud Run sirve ${live:-?}, no $IMAGE; no se borra nada."; return 0
  fi
  prune_package api "$IMAGE" || return 1
  # La base sobre la que está montada la imagen desplegada.
  prune_package api-deps "$DEPS_IMAGE" || return 1
  if "${G[@]}" artifacts packages describe api-migrate --repository "$REPO" --location "$REGION" >/dev/null 2>&1; then
    echo "    borrando api-migrate (ya no se usa)"
    "${G[@]}" artifacts packages delete api-migrate --repository "$REPO" --location "$REGION" >/dev/null || return 1
  fi
}

# El despliegue ya está hecho: si la limpieza falla, se avisa y ya.
prune() {
  prune_images || echo "⚠ No se pudieron borrar las imágenes viejas de Artifact Registry (el despliegue está hecho)."
}

# Los seeds con la imagen que se le pase (por defecto, la que sirve Cloud Run).
# Corren en el orden de SEEDS: IAM, secciones, los del proyecto y agentes.
seed() {
  local image="${1:-$(current_image)}" cmd="" s
  for s in $SEEDS; do cmd="${cmd:+$cmd && }node dist/seeds/${s}.js"; done
  "${G[@]}" run jobs deploy "${SERVICE}-seed" --region "$REGION" --image "$image" \
    --service-account "$SA" \
    --env-vars-file "$CLOUDRUN_ENV_FILE" \
    --set-secrets "/secrets/.env=${SECRET}:latest" \
    ${CLOUDSQL_FLAGS[@]+"${CLOUDSQL_FLAGS[@]}"} \
    --command sh \
    --args=-c,"$cmd" \
    --max-retries 0 --task-timeout 900
  "${G[@]}" run jobs execute "${SERVICE}-seed" --region "$REGION" --wait
}

# ¿Han cambiado los seeds desde lo que está desplegado? Ante la duda, sí.
needs_seed() {
  if [ "${FORCE_SEED:-}" = 1 ]; then echo "› Seeds: forzados (FORCE_SEED=1)."; return 0; fi
  local image deployed
  image="$(current_image 2>/dev/null || true)"
  deployed="${image##*/api:}"
  if [ -z "$image" ] || [ "$deployed" = "$image" ]; then
    echo "› Seeds: no sé qué commit está desplegado ($image), se ejecutan."; return 0
  fi
  if ! git -C "$ROOT" cat-file -e "${deployed}^{commit}" 2>/dev/null; then
    echo "› Seeds: el commit desplegado ($deployed) no está en el historial, se ejecutan."; return 0
  fi
  if git -C "$ROOT" diff --quiet "$deployed" HEAD -- "${SEED_PATHS[@]}"; then
    echo "› Seeds: sin cambios desde $deployed, no se ejecuta el job."; return 1
  fi
  echo "› Seeds con cambios desde $deployed:"
  git -C "$ROOT" diff --name-only "$deployed" HEAD -- "${SEED_PATHS[@]}" | sed 's/^/    /'
  return 0
}

# Migra y siembra si hace falta, siempre antes de desplegar.
prepare_release() {
  migrate_if_needed
  if needs_seed; then seed "$IMAGE"; fi
}

case "${1:-all}" in
  # Revisión nueva (sufijo) para que la API relea el secreto aunque la imagen no cambie.
  secrets) ensure_base; push_secret; deploy "$(current_image)" --revision-suffix "s$(date +%s)" ;;
  seed) seed ;;
  all) ensure_base; push_secret; build; migrate; seed "$IMAGE"; deploy "$IMAGE"; prune ;;
  ci) build; prepare_release; deploy "$IMAGE"; prune ;;
  build) build ;;
  release) prepare_release; deploy "$IMAGE"; prune ;;
  migrate) build; migrate ;;
  *) echo "Uso: $0 [all|ci|build|release|migrate|secrets|seed]"; exit 1 ;;
esac
