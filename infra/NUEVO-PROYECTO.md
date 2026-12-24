# Montar un proyecto nuevo sobre Core

Core (`main`) trae la plataforma común: despliegue de la API en Cloud Run con
Terraform y Cloudflare delante, builds nativos en el Mac, actualizaciones en
caliente (OTA), login con Apple, sesiones renovables, OAuth 2.1 para conectores
MCP y agentes de IA. Cada proyecto vive en su rama (`<proyecto>-dev`, como
`brio-dev` o `andanzas-dev`) y solo añade su configuración y su dominio.

En los ejemplos el proyecto se llama `miapp`.

## 1. API en Cloud Run

- [ ] `apps/api/deploy/project.env` desde `project.env.example`: proyecto de
      GCP, `SERVICE=miapp-api`, `EXTRA_SEEDS` (los seeds del proyecto) y
      `GH_BRANCH=miapp-dev`.
- [ ] `apps/api/deploy/cloudrun.env.yaml` desde `cloudrun.env.example.yaml`:
      `APP_URL`, `OAUTH_ISSUER_URL`, bucket, `CORS_ORIGINS`…
- [ ] `apps/api/.env.cloudrun` (NO se commitea) con los secretos: BBDD, JWT,
      R2, OpenAI, Google, `APPLE_CLIENT_ID`… y `apps/api/deploy/deploy.sh`
      para el primer despliegue (sube el secreto, construye, migra y despliega).
- [ ] `apps/api/deploy/setup-github-deploy.sh` (una vez) para que GitHub
      Actions despliegue sin claves.
      ⚠️ El proveedor de Workload Identity (`github-oidc`) es uno por proyecto
      de GCP y queda limitado a **una** rama: si dos proyectos comparten
      `core-502518`, el segundo usa su propio pool y cuenta
      (`github_wif_pool_id`, `github_deploy_account_id` del módulo
      `cloud-run-api`) y pasa sus secretos a `deploy-api.yml` (ejemplo:
      `deploy-unaly-api.yml` en `bodas-dev`).

Detalles: [`apps/api/deploy/README.md`](../apps/api/deploy/README.md).

## 2. Cloudflare + Terraform

- [ ] Copiar `infra/terraform/envs/_plantilla` a `infra/terraform/envs/miapp-dev`,
      crear `terraform.tfvars` y `backend.hcl` y aplicar.
- [ ] Si la zona ya la gestiona otro entorno (WAF, rate limiting y ajustes son
      únicos por zona): `manage_zone_rules = false` en `cloudflare-edge`.
- [ ] Frontends en Pages con dominio propio: módulo `cloudflare-pages` (ejemplo
      en `envs/unaly-dev` de `bodas-dev`).

Detalles: [`infra/terraform/README.md`](terraform/README.md).

## 3. App móvil

- [ ] `apps/mobile/native.config.yml`: `app.id`, `app.name`, textos de
      permisos, esquemas de URL, entitlements y, si los hay, código nativo
      propio (`ios.sources`, `ios.extensions`, `ios.rootViewController`).
- [ ] `apps/mobile/capacitor.config.ts`: `appId` y `appName` (los mismos).
- [ ] `apps/mobile/.env.production`: `VITE_API_URL` de producción.
- [ ] `apps/mobile/ota/config.json`: `appId`. La clave pública
      (`ota/public.pem`) es la misma para todas las apps.
- [ ] Builds desde el backoffice: `GITHUB_BUILDS_TOKEN` y
      `GITHUB_BUILDS_REF=miapp-dev` en el secreto de la API.

Detalles: [`apps/mobile/NATIVE.md`](../apps/mobile/NATIVE.md),
[`apps/mobile/RUNNER.md`](../apps/mobile/RUNNER.md) y
[`apps/mobile/ota/README.md`](../apps/mobile/ota/README.md).

## 4. Workflows del proyecto

Los de `main` son reutilizables (`workflow_call`): el proyecto pone en su rama
unos workflows finos con su rama, sus rutas y sus valores. Ejemplo:

`.github/workflows/miapp-deploy-api.yml`

```yaml
name: Deploy miapp API
on:
  push:
    branches: [miapp-dev]
    paths: ['apps/api/**', 'packages/**', 'pnpm-lock.yaml']
  workflow_dispatch:
    inputs:
      force_migrate: { type: boolean, default: false }
      force_deps: { type: boolean, default: false }
      force_seed: { type: boolean, default: false }
permissions:
  contents: read
  id-token: write
jobs:
  deploy:
    uses: ./.github/workflows/deploy-api.yml
    with:
      force_migrate: ${{ inputs.force_migrate || false }}
      force_deps: ${{ inputs.force_deps || false }}
      force_seed: ${{ inputs.force_seed || false }}
    secrets: inherit
```

`.github/workflows/miapp-deploy-backoffice.yml`

```yaml
name: Deploy miapp backoffice
on:
  push:
    branches: [miapp-dev]
    paths: ['apps/backoffice/**', 'packages/**', 'pnpm-lock.yaml']
  workflow_dispatch:
permissions:
  contents: read
jobs:
  deploy:
    uses: ./.github/workflows/deploy-backoffice.yml
    with:
      api_url: https://miapp-api.example.com
      pages_project: miapp-backoffice
      production_branch: miapp-dev
    secrets: inherit
```

`.github/workflows/miapp-publish-ota.yml`

```yaml
name: Publish miapp OTA
on:
  push:
    branches: [miapp-dev]
    paths: ['apps/mobile/**', 'packages/**', 'pnpm-lock.yaml']
  workflow_dispatch:
    inputs:
      notes: { description: Qué lleva, required: false }
permissions:
  contents: read
  deployments: write
  actions: read
  id-token: write
jobs:
  publish:
    uses: ./.github/workflows/publish-ota.yml
    with:
      api_url: https://miapp-api.example.com
      api_workflow: miapp-deploy-api.yml
      notes: ${{ inputs.notes || '' }}
    secrets: inherit
```

`mobile-build.yml` no necesita nada: lo lanza la API (o Actions › Mobile build)
sobre la rama que se elija. La etiqueta del runner del Mac va en la variable del
repo `MOBILE_RUNNER_LABEL` (por defecto `mac-builder`).

## 5. Lo propio del proyecto

- Módulo de la API en `apps/api/src/modules/<proyecto>` (y sus modelos en
  `schema.prisma` con prefijo propio).
- Herramientas para los agentes de IA: el módulo las registra al arrancar en
  `AgentToolRegistry`; el agente y sus skills, en un seed propio o desde el
  backoffice.
- Servidor MCP con OAuth: el módulo registra su scope con
  `registerOAuthScope('miapp', 'Qué puede hacer el conector…')` y añade la ruta de
  sus metadatos (`.well-known/oauth-protected-resource/v1/miapp/mcp`) a las
  exclusiones del prefijo en `apps/api/src/main.ts`.
