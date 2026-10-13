# Runbook operativo — @pedidos/ops

Operación del desarrollador sobre el proyecto Supabase remoto (workflow remote-only, sin stack local): respaldo, ciclo de vida de tenants, higiene de imágenes y deploy.

## Prerrequisitos

- `.env` raíz con `SUPABASE_URL` y `SUPABASE_SECRET_KEY` (solo scripts `ops`; jamás `PUBLIC_*` ni en frontend).
- Node.js ≥ 22.12.0 y CLI `supabase` (para `db dump` y `db push`).
- Migraciones aplicadas (`supabase db push`), sin pendientes.

## Comandos rápidos

| Operación | Comando |
|---|---|
| Alta de negocio | `npm run ops -- provision --slug <slug> --name "<n>" --email <e> --whatsapp <w> --instagram <i>` |
| Agregar miembro | `npm run ops -- add-member --slug <slug> --email <email> [--password <pass>]` |
| Quitar miembro | `npm run ops -- remove-member --slug <slug> --email <email>` |
| Actualizar negocio | `npm run ops -- update-business --slug <slug> [--name <n>] [--whatsapp <w>] [--instagram <i>]` |
| Listar | `npm run ops -- list [--slug <slug>] [--panel-due]` |
| Reset de password | `npm run ops -- reset-password --email <email>` |
| GC de huérfanos | `npm run ops -- gc-images` (dry-run; `--yes` borra) |
| Fijar cobro del panel | `npm run ops -- set-panel-access --slug <slug> --months 6` |
| Suspender / rehabilitar panel | `npm run ops -- suspend-panel --slug <slug>` · `npm run ops -- resume-panel --slug <slug>` |
| **Baja de negocio** | `npm run ops -- delete-business --slug <slug> --yes` |
| Deploy de un sitio | `npm run deploy -- <admin\|demo-site>` |

Todos los comandos se ejecutan desde la raíz del repo.

## Procedimientos

### 1. Backup de la base

Sin backups automáticos ni PITR en free (README §22). Exportar **mensualmente** (y antes de cambios de esquema), fuera del proveedor:

```bash
supabase db dump --db-url "$SUPABASE_URL" -f "backup-$(date +%Y%m%d).sql"
```

- Storage no está incluido en el dump: exportar el bucket aparte si se quiere respaldar imágenes, o asumir el riesgo.
- La pérdida máxima depende de la frecuencia de exportación.

### 2. Restauración (alto nivel)

- Solo se puede volver a un punto de exportación manual.
- Restaurar schema+datos desde el dump; **recrear usuarios de Auth por Dashboard** (el dump no restaura `auth.users` en este flujo).
- Verificar policies de RLS tras restaurar.

### 3. Alta de negocio

```bash
npm run ops -- provision --slug pizzeria-maria --name "Pizzeria Maria" --email maria@dominio.com --whatsapp +5491122334455 --instagram pizzeriamaria
```

- Idempotente; usa **invitación por email** salvo `--password`.
- El slug es el identificador público y **no se renombra**; las invitaciones tienen rate limits en free.

### 4. Baja de negocio

```bash
npm run ops -- delete-business --slug <slug> --yes
```

- **Irreversible**: datos + carpetas de imágenes + cuentas Auth (solo las sin otras membresías).
- Requiere `--yes`. Exportar backup antes si el negocio tiene valor.

### 5. Miembros

```bash
npm run ops -- add-member --slug <slug> --email <email> [--password <pass>]
npm run ops -- remove-member --slug <slug> --email <email>
npm run ops -- reset-password --email <email>
```

### 6. GC de huérfanos (imágenes)

`npm run ops -- gc-images` lista las imágenes de `product-images` sin referencia en la base (`products.image_path`, `variants.image_path`, `businesses.logo_path`), con ≥ 48 h de antigüedad. Dry-run por defecto; `--yes` las borra.

- Enumera el bucket y lo compara contra las rutas referenciadas; el borrado va por Storage API (lotes). Cubre también archivos fuera de carpetas de negocio.
- Usa `SUPABASE_URL` + `SUPABASE_SECRET_KEY`; no requiere secretos extra.

### 7. Salud

- `npm run ops -- list` → inventario de negocios.
- `supabase db push` → no debe detectar migraciones pendientes en estado estable.
- Revisar advisors de seguridad (RLS) periódicamente (README §6).
- Sin error tracking ni uptime tools: la validación es esta sección + dashboard de Cloudflare (README §25).

### 8. Salud de límites (uso razonable)

Límites free (globales, compartidos): **500 MB de base** (límite duro: read-only al superarlo), **5 GB de egress/mes**, **1 GB de storage**. Revisión **mensual manual**:

1. Tamaño de base: `select pg_size_pretty(sum(pg_total_relation_size(c.oid))) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public';` — umbral read-only: 500 MB.
2. Egress y storage: Dashboard de Supabase → Usage (no hay API pública de egress en free).

Escalera de acción: <60 % normal; 60–79 % observar; 80–89 % actuar (GC de huérfanos, re-compresión, avisar al tenant más pesado); ≥90 % avisar y optimizar (sin pausar altas ni subidas); si persiste, evaluar migrar de plan como último recurso (README §20).

### 9. Negocio de desarrollo (demo)

Sin seed SQL: el negocio y su usuario se crean con `ops provision`, y el catálogo se carga desde el panel.

```bash
npm run ops -- provision --slug cliente-demo --name "Cliente Demo" --email demo@pedidos.tests --password '<dev-password>' --whatsapp +5491122334455 --instagram clientedemo
```

- `--password` (dev-only) evita los rate limits de invitación por email.
- Repetible e idempotente: no duplica negocio ni membresía.

### 10. Deploy de sitios (Cloudflare Pages)

Build local + Direct Upload (ADR 0003). La versión de wrangler y los targets viven en `deploy.config.mjs`.

Una vez:

```bash
npx wrangler@4.148.0 login
npx wrangler@4.148.0 pages project create pedidos-admin --production-branch=main
npx wrangler@4.148.0 pages project create pedidos-demo --production-branch=main
```

Por publicación (desde la raíz):

```bash
npm run deploy -- admin
npm run deploy -- demo-site
```

- Construye el workspace (`astro build`; en los sitios corre el guard de slug en `prebuild`) y publica `dist/`.
- Rama de producción fija en `deploy.config.mjs` (`--branch=main`); el deploy nunca cae en preview.
- El slug y `PUBLIC_SUPABASE_*` se hornean en el build desde el `.env` raíz; no se configuran env vars en Pages.
- Revertir: dashboard de Cloudflare → Pages → proyecto → Deployments → Rollback.

### 11. Tests de RLS (Supabase local)

Suite pgTAP en `supabase/tests/database/`. Requiere **Docker Desktop** y RAM suficiente (~7 GB; recomendado 16 GB).

```bash
supabase start      # stack local (Postgres 17)
supabase db reset   # aplica la migración a la base local
npm run test:db     # pgTAP (cada test se revierte)
supabase stop       # apagar al terminar
```

Corre contra el **stack local**, nunca contra el remoto. Al cambiar esquema/policies: repetir `db reset` + `test:db`.

### 12. Onboarding de un sitio de cliente (manual)

Se crea **a mano tomando `apps/demo-site` como referencia** (ADR 0007); no hay scaffold.

1. Alta: `npm run ops -- provision --slug <slug> --name "<nombre>" --email <email> --whatsapp <wa> --instagram <ig>`.
2. Copiar `apps/demo-site` → `apps/site-<slug>`: `package.json` (`@pedidos/site-<slug>`, deps `@pedidos/core`/`@pedidos/ui`/`@supabase/supabase-js`, `prebuild: node ../../scripts/check-site-slug.mjs`), `astro.config.mjs` (`site` + `envDir: '../../'`), `tsconfig.json`, `src/data/site.ts`, `src/styles/theme.css`, `src/lib/{supabase,app}.ts`, `src/layouts/layout.astro`, `src/pages/index.astro`, `public/favicon.svg`.
3. `src/data/site.ts`: `businessSlug` y `domain` (provisional `pedidos-<slug>.pages.dev`).
4. Personalizar `theme.css` (tokens) y markup; `app.ts` usa `bootstrapStorefront` (`@pedidos/ui`).
5. `npm install`; `npm run check -w @pedidos/site-<slug>`; `npm run build -w @pedidos/site-<slug>`.
6. Dominio y deploy: `npm run deploy -- site-<slug>`.

Los `apps/site-*` se descubren por convención (workspace, proyecto `pedidos-<slug>`, dominio de `site.ts`).

### 13. Operación continua (mensual)

Checklist del operador, una vez por mes (y antes de cambios de esquema):

1. **Backup** (§1): dump con copia fuera del proveedor (Storage fuera del respaldo; riesgo aceptado).
2. **Límites** (§8): tamaño de base + egress/storage en el dashboard; aplicar la escalera (README §20).
3. **GC de huérfanos** (§6): `npm run ops -- gc-images` y, si corresponde, `--yes`.
4. **Inventario**: `npm run ops -- list`.
5. **Cobros del panel** (§14): `npm run ops -- list --panel-due`.
6. **Migraciones**: `supabase db push` sin pendientes.
7. **Seguridad**: advisors de RLS.

### 14. Cobro y vigencia del acceso al panel

El sitio se cobra una vez; el acceso al panel, aparte, como servicio recurrente (mínimo 6 meses; README §20).

```bash
# Fijar/renovar (rehabilita el panel); --until <fecha> para fecha exacta
npm run ops -- set-panel-access --slug <slug> --months 6

# Vencimientos (manual, sin aviso automático)
npm run ops -- list --panel-due

# Corte / reanudación (manual; el sitio público no se afecta)
npm run ops -- suspend-panel --slug <slug>
npm run ops -- resume-panel  --slug <slug>
```

Plazos menores al mínimo se rechazan salvo `--force`. La suspensión la hace cumplir RLS sobre las escrituras; el panel queda en modo consulta.

## Notas de seguridad

- `SUPABASE_SECRET_KEY` (rol `service_role`): solo `ops` y este runbook; jamás en frontend, `PUBLIC_*` ni el repo.
- Nunca editar migraciones ya aplicadas; los cambios de esquema van por `supabase db push` (README §8).
