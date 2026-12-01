# Pendiente: cargar los ejercicios nuevos en producción

> **Actualización:** el deploy ya siembra solo cuando cambian los seeds o los
> controllers (igual que las migraciones). El próximo push a `brio-dev` que
> toque la API ejecutará el seed con los 41 ejercicios nuevos, porque el
> commit desplegado (#297) no lo llegó a ejecutar. Lo de abajo solo hace falta
> si quieres forzarlo a mano o ver cómo se hace: *Run workflow* con
> «force_seed» en Actions, o `FORCE_SEED=1 apps/api/deploy/deploy.sh ci`.

El PR #297 (ya fusionado en `brio-dev`) añade 41 ejercicios al catálogo de
Brío y 15 alias de Hevy. El despliegue de la API terminó bien (run #17 de
«Deploy Brío API»), pero **el seed no se ejecuta solo**: hasta que lo lances,
los ejercicios nuevos no están en la base de datos y no salen en la app.

## Qué hacer

Desde una máquina con acceso a GCP (`gcloud auth login` hecho):

```bash
apps/api/deploy/deploy.sh seed
```

Ejecuta el job `brio-api-seed` de Cloud Run con la imagen ya desplegada. Corre
en este orden: `seed-iam`, `sync-api-sections`, `seed-sections`, `seed-brio`,
`seed-agents`. Es idempotente (se puede repetir sin problema).

## Comprobar que ha ido bien

- [ ] El job termina sin error (`--wait` lo espera).
- [ ] En la app, **Rutinas › añadir ejercicio**: buscar «isométrico» y
      «Z press»; deben aparecer.
- [ ] Backoffice › Brío › Ejercicios: el total sube de 328 a 369.

## Qué se ha añadido

- **41 ejercicios** en `apps/api/src/seeds/brio-exercises-hevy.data.ts`, con
  nombre en español, músculos, descripción y 3 pasos. Sin animación.
  Incluye el **Press banca isométrico** (medido por tiempo).
- **15 alias** en `apps/api/src/modules/brio/domain/services/hevy.ts` para que
  títulos de Hevy que ya existían con otro código casen en vez de duplicarse.

## Ojo

La lista sale del conocimiento del catálogo de Hevy, **no verificada** contra
su API real. Para cerrar el hueco:

```bash
HEVY_API_KEY=xxxx pnpm --filter @core/api hevy:coverage
```

y pasar el `apps/api/hevy-coverage.json` resultante para añadir lo que falte.
