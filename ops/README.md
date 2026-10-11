# Runbook operativo — @pedidos/ops

Operación del desarrollador sobre el proyecto Supabase remoto (workflow remote-only, sin stack local). Procedimientos de respaldo, ciclo de vida de tenants e higiene de imágenes.

## Prerrequisitos

- `.env` raíz con `SUPABASE_URL` y `SUPABASE_SECRET_KEY` (solo scripts `ops`; jamás `PUBLIC_*` ni en frontend).
- Node.js ≥ 22.12.0.
- CLI `supabase` (para `db dump` y `db push`).
- Migraciones aplicadas (`supabase db push`) — sin migraciones locales pendientes.

## Comandos rápidos

| Operación | Comando |
|---|---|
| Alta de negocio | `npm run ops -- provision --slug <slug> --name "<n>" --email <e> --whatsapp <w> --instagram <i>` |
| Negocio de desarrollo | `npm run ops -- provision --slug cliente-demo --name "Cliente Demo" --email demo@pedidos.tests --password '<dev-password>' --whatsapp +5491122334455 --instagram clientedemo` |
| Agregar miembro | `npm run ops -- add-member --slug <slug> --email <email> [--password <pass>]` |
| Quitar miembro | `npm run ops -- remove-member --slug <slug> --email <email>` |
| Actualizar negocio | `npm run ops -- update-business --slug <slug> [--name <n>] [--whatsapp <w>] [--instagram <i>]` |
| Listar | `npm run ops -- list [--slug <slug>]` |
| Reset de password | `npm run ops -- reset-password --email <email>` |
| Secrets del GC | `npm run ops -- setup-vault` |
| Fijar cobro del panel | `npm run ops -- set-panel-access --slug <slug> --months 6` |
| Suspender panel | `npm run ops -- suspend-panel --slug <slug>` |
| Rehabilitar panel | `npm run ops -- resume-panel --slug <slug>` |
| Secrets del aviso de cobro | `npm run ops -- setup-notify --email <e> --maileroo-key <k> --from <remitente>` |
| **Baja de negocio** | `npm run ops -- delete-business --slug <slug> --yes` |
| Deploy de un sitio | `npm run deploy -- <admin\|demo-site>` |

Todos los comandos se ejecutan desde la raíz del repo.

## Procedimientos

### 1. Backup de la base

Plan gratuito de Supabase: **no hay backups automáticos ni PITR** (README §22). Exportar periódicamente, fuera del proveedor:

```bash
supabase db dump --db-url "$SUPABASE_URL" -f "backup-$(date +%Y%m%d).sql"
```

- Guardar la copia fuera de Supabase (máquina local, otro bucket, etc.).
- Los **objetos de Storage no están en el dump de la base**: exportar el bucket aparte si se quiere respaldar imágenes (descarga de `product-images`), o asumir el riesgo de pérdida.
- La pérdida máxima depende de la frecuencia de exportación.
- Frecuencia: **mensual** (y antes de cambios de esquema). El respaldo del bucket queda a criterio/riesgo del operador.

### 2. Restauración (alto nivel)

- Sin PITR: solo se puede volver a un punto de exportación manual.
- Restaurar el schema+datos desde el dump; **recrear usuarios de Auth por Dashboard** (los dumps de DB no restauran `auth.users` de forma directa en este flujo).
- Verificar policies de RLS y estado del GC tras restaurar.

### 3. Alta de negocio

```bash
npm run ops -- provision --slug pizzeria-maria --name "Pizzeria Maria" --email maria@dominio.com --whatsapp +5491122334455 --instagram pizzeriamaria
```

- Idempotente; usa **invitación por email** salvo `--password`.
- El slug es el identificador público y **no se renombra**.
- El email de invitación tiene rate limits en plan gratuito.

### 4. Baja de negocio

```bash
npm run ops -- delete-business --slug <slug> --yes
```

- **Irreversible**: borra datos + carpetas de imágenes + cuentas Auth (solo las sin otras membresías).
- Requiere confirmación explícita (`--yes`). Antes de ejecutar: exportar backup si el negocio tiene valor.

### 5. Miembros

```bash
npm run ops -- add-member --slug <slug> --email <email> [--password <pass>]
npm run ops -- remove-member --slug <slug> --email <email>
npm run ops -- reset-password --email <email>
```

### 6. GC de huérfanos (imágenes)

El job `product-images-gc` corre diario (03:00 UTC) vía `pg_cron` y borra objetos de `product-images` sin referencia en la base y con ≥ 48 h de antigüedad.

- **Verificar que corre**: consultar el job y su última ejecución en la base (o logs).
- **Setup de secrets**: si el GC falla por credenciales, correr `npm run ops -- setup-vault` (requiere la función `set_app_secret` aplicada y credenciales en `.env`). Idempotente.
- El borrado va por la Storage API (`pg_net`), no por DELETE directo (protect_delete).

### 7. Salud

- `npm run ops -- list` → inventario de negocios.
- `supabase db push` → detecta migraciones pendientes (no debe haberlas en un estado estable).
- Revisar advisors de seguridad (RLS) periódicamente; RLS es la frontera de aislamiento (README §6).
- Decisión: sin error tracking (Sentry) ni uptime tools por ahora — la validación es esta sección + dashboard de Cloudflare (README §25).

### 8. Salud de límites (uso razonable)

Límites del plan gratuito (globales, compartidos): **500 MB de base** (límite duro: read-only al superarlo), **5 GB de egress/mes**, **1 GB de storage**.

Revisión **mensual manual**:
1. Tamaño de base: `select pg_size_pretty(sum(pg_total_relation_size(c.oid))) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public';` — umbral read-only: 500 MB.
2. Egress y storage: Dashboard de Supabase → Usage (no hay API pública de egress en free).

Escalera de acción (global):
- < 60%: normal.
- 60–79%: observar tendencia.
- 80–89%: correr GC de huérfanos (`private.delete_orphan_images`), re-compresión de imágenes, avisar al tenant más pesado para que limpie.
- ≥ 90%: **avisar al tenant más pesado y optimizar** (sin pausar altas ni subidas); si persiste, evaluar migrar de plan como último recurso (§20).

### 9. Negocio de desarrollo (demo)

Bootstrap del entorno de desarrollo sin seed SQL: el negocio y su usuario admin se crean con `ops provision`, y el catálogo se carga desde el panel admin.

```bash
npm run ops -- provision --slug cliente-demo --name "Cliente Demo" --email demo@pedidos.tests --password '<dev-password>' --whatsapp +5491122334455 --instagram clientedemo
```

- Usa `--password` (dev-only, no reutilizar) para evitar los rate limits de invitación por email del plan gratuito.
- El catálogo de prueba (categorías, productos, variantes, promociones) se carga desde el panel admin; no hay `seed.sql`.
- Repetible e idempotente: re-ejecutar `provision` no duplica negocio ni membresía.

### 10. Deploy de sitios (Cloudflare Pages)

Build local + Direct Upload (ADR 0003). La versión de wrangler y los targets (workspace, `dist`, proyecto, dominio) viven en `deploy.config.mjs`.

Requisitos (una vez):

- Cuenta de Cloudflare.
- `npx wrangler@4.148.0 login` (sesión OAuth local).
- Crear los proyectos:

```bash
npx wrangler@4.148.0 pages project create pedidos-admin --production-branch=main
npx wrangler@4.148.0 pages project create pedidos-demo --production-branch=main
```

Deploy (por cada publicación, desde la raíz):

```bash
npm run deploy -- admin
npm run deploy -- demo-site
```

- Construye el workspace (`astro build`; en los sitios corre el guard de slug en `prebuild`) y publica `dist/` con `wrangler pages deploy`.
- La rama de producción está fijada en `deploy.config.mjs` (`PRODUCTION_BRANCH = 'main'`); el deploy pasa `--branch=main`, así nunca cae en un preview por estar en otra rama.
- El slug (`src/data/site.ts`) y `PUBLIC_SUPABASE_*` se hornean en el build desde el `.env` raíz; **no** se configuran env vars en el proyecto Pages.
- Dominios: `pedidos-admin.pages.dev` y `pedidos-demo.pages.dev`.
- Revertir: dashboard de Cloudflare → Pages → proyecto → Deployments → Rollback.

### 11. Tests de RLS (Supabase local)

Suite pgTAP en `supabase/tests/database/` (RLS habilitada en todas las tablas públicas, visibilidad anon y aislamiento entre negocios).

Requiere **Docker Desktop** y RAM suficiente (~7 GB; recomendado 16 GB).

```bash
supabase start      # levanta el stack local (Postgres 17)
supabase db reset   # aplica la migración a la base local
npm run test:db     # corre pgTAP (cada test se revierte)
supabase stop       # apagar al terminar
```

- Corre contra el **stack local**, no contra el remoto: sin riesgo para dev/prod.
- Cada archivo de test se ejecuta en su propia transacción y se revierte.
- Al cambiar el esquema/policies: repetir `supabase db reset` y `npm run test:db`.

### 12. Onboarding de un sitio de cliente (manual)

Los sitios a medida se crean **manualmente tomando `apps/demo-site` como referencia** (ADR 0007); no hay scaffold.

1. Alta del negocio: `npm run ops -- provision --slug <slug> --name "<nombre>" --email <email> --whatsapp <wa> --instagram <ig>`.
2. Crear `apps/site-<slug>` copiando la estructura de `apps/demo-site`: `package.json` (nombre `@pedidos/site-<slug>`, deps `@pedidos/core`/`@pedidos/ui`/`@supabase/supabase-js`, script `prebuild: node ../../scripts/check-site-slug.mjs`), `astro.config.mjs` (`site` + `envDir: '../../'`), `tsconfig.json`, `src/data/site.ts`, `src/styles/theme.css`, `src/lib/{supabase,app}.ts`, `src/layouts/layout.astro`, `src/pages/index.astro`, `public/favicon.svg`.
3. En `src/data/site.ts`: `businessSlug = '<slug>'` y `domain` (provisional `pedidos-<slug>.pages.dev`).
4. Personalizar `src/styles/theme.css` (tokens) y el markup; `app.ts` llama a `bootstrapStorefront` (en `@pedidos/ui`).
5. `npm install`; `npm run check -w @pedidos/site-<slug>`; `npm run build -w @pedidos/site-<slug>` (el guard pasa con slug real).
6. Dominio (propio o subdominio de plataforma) y deploy: `npm run deploy -- site-<slug>`.

Los `apps/site-*` se descubren en el deploy por convención (workspace del `package.json`, proyecto `pedidos-<slug>`, dominio de `site.ts`).

### 13. Operación continua (mensual)

Checklist único del operador, una vez por mes (y antes de cambios de esquema). Cada punto abre su sección del runbook:

1. **Backup de la base** (§1): `supabase db dump` con copia fuera del proveedor; Storage fuera del respaldo (riesgo aceptado, README §22).
2. **Límites de uso razonable** (§8): tamaño de base por query (umbral read-only 500 MB); egress/storage en el dashboard; aplicar la escalera de umbrales (README §20).
3. **GC de huérfanos** (§6): verificar que el job `product-images-gc` (diario 03:00 UTC) existe y corrió; si rotaron credenciales, `npm run ops -- setup-vault`.
4. **Inventario**: `npm run ops -- list` (incluye estado y vencimiento del panel).
5. **Cobros del panel** (§14): revisar que el job `panel-access-reminder` (semanal) corre; atender los avisos de vencimiento.
6. **Migraciones**: `supabase db push` sin cambios pendientes.
7. **Seguridad**: revisar advisors de RLS.

### 14. Cobro y vigencia del acceso al panel

El **sitio** se cobra una sola vez; el **acceso al panel** se cobra aparte, como servicio recurrente negociado con el negocio (mínimo 6 meses; el medio de pago lo acuerda el operador). Ver ADR 0008 y README §20.

- **Fijar/renovar** el plazo al cobrar (rehabilita el panel y resetea el aviso):
  ```bash
  npm run ops -- set-panel-access --slug <slug> --months 6
  # o una fecha exacta:  --until 2027-04-08
  ```
  Plazos menores al mínimo de 6 meses se rechazan salvo `--force`.
- **Aviso automático**: el job `panel-access-reminder` corre **semanal** (lunes 12:00 UTC ≈ 09:00 ARG) y envía **un email al operador** por cada negocio con `panel_access_until` vencido y aún sin avisar. Exige los secrets en Vault:
  ```bash
  npm run ops -- setup-notify --email <operador@...> --maileroo-key <sending-key> --from <remitente@dominio-maileroo>
  ```
  Avisa **una sola vez por vencimiento**; al fijar una nueva fecha con `set-panel-access` se resetea.
- **Cortar el acceso** (manual): no se corta solo.
  ```bash
  npm run ops -- suspend-panel --slug <slug>   # bloquea la gestión (RLS); el sitio público sigue igual
  npm run ops -- resume-panel  --slug <slug>   # lo rehabilita
  ```
- La suspensión la hace cumplir **RLS** sobre las policies de escritura (catálogo, negocio y Storage); el panel muestra un aviso y queda en modo consulta.

## Notas de seguridad

- `SUPABASE_SECRET_KEY` habilita el rol `service_role`: **solo** para `ops` y procedimientos de este runbook; jamás en frontend, jamás `PUBLIC_*`, jamás en el repo.
- Nunca editar migraciones ya aplicadas; los cambios de esquema van por `supabase db push` (README §8).
