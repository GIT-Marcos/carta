# Runbook operativo — @carta/ops

Operación del desarrollador sobre el proyecto Supabase remoto (workflow remote-only, sin stack local): respaldo, ciclo de vida de negocios, higiene de imágenes y deploy.

## Prerrequisitos

- `.env` raíz con `SUPABASE_URL`, `SUPABASE_SECRET_KEY` y `ADMIN_URL` (solo scripts `ops`; jamás `PUBLIC_*` ni en frontend). `ADMIN_URL` es la URL pública del panel, sin barra final: en producción `https://rapicarta-admin.pages.dev`; para probar el flujo local se puede usar temporalmente `http://localhost:4321` (y esa URL debe estar en Redirect URLs).
- Node.js ≥ 22.12.0 y CLI `supabase` (para `db dump` y `db push`).
- Docker Desktop corriendo (requerido por `supabase db dump`) y proyecto linkeado (`supabase link --project-ref <ref>`) con el CLI logueado (`supabase login`).
- Migraciones aplicadas (`supabase db push`), sin pendientes.

## Comandos rápidos

| Operación | Comando |
|---|---|
| Backup de datos | `npm run ops -- backup --out <dir>` |
| Alta de negocio | `npm run ops -- provision --slug <slug> --name "<n>" --email <e> --whatsapp <w> --instagram <i>` |
| Agregar miembro | `npm run ops -- add-member --slug <slug> --email <email> [--password <pass>]` |
| Reenviar invitación | `npm run ops -- resend-invite --email <email>` |
| Quitar miembro | `npm run ops -- remove-member --slug <slug> --email <email>` |
| Actualizar negocio | `npm run ops -- update-business --slug <slug> [--name <n>] [--whatsapp <w>] [--instagram <i>] [--site-url <url>]` |
| Listar | `npm run ops -- list [--slug <slug>] [--panel-due] [--pending-invites]` |
| Reset de password | `npm run ops -- reset-password --email <email>` |
| GC de huérfanos | `npm run ops -- gc-images` (dry-run; `--yes` borra) |
| Fijar cobro del panel | `npm run ops -- set-panel-access --slug <slug> --months 6` |
| Suspender / rehabilitar panel | `npm run ops -- suspend-panel --slug <slug>` · `npm run ops -- resume-panel --slug <slug>` |
| **Baja de negocio** | `npm run ops -- delete-business --slug <slug> --yes` |
| Deploy de un sitio | `npm run deploy -- <admin\|demo-site\|landing>` |

Todos los comandos se ejecutan desde la raíz del repo.

## Procedimientos

### 1. Backup de la base

Sin backups automáticos ni PITR en free (docs/arquitectura.md §22). El respaldo es **manual**: correr **mensualmente** y antes de cambios de esquema o de `delete-business`, con una copia fuera del proveedor (RPO 30 días).

```bash
npm run ops -- backup --out "<carpeta-fuera-del-repo>"
```

- `--out` es obligatorio. Si la ruta es relativa se resuelve contra el directorio desde donde se invocó npm (`INIT_CWD`), no contra `ops/`; se recomienda una ruta **absoluta y fuera del repo**. Si la carpeta queda dentro del repo, el comando emite una advertencia (no falla).
- Genera `<dir>/backup-YYYY-MM-DD_HH-mm-ss/` (UTC). Si la carpeta ya existe, falla y nunca sobrescribe. Cualquier falla aborta con exit ≠ 0 y sin carpeta final (escritura atómica: carpeta temporal que se renombra al terminar).

**Artefactos y alcance:**

- `data.sql`: dump data-only de `public` (`businesses`, `business_memberships`, `business_hours`, `categories`, `products`, `presentations`, `promotions`, `promotion_items`, `option_groups`, `options`). Sin schema, sin `auth`, sin `storage`.
- `users.json`: todos los usuarios Auth con `id`, `email`, `created_at` y `last_sign_in_at`, y todas las membresías con `user_id`, `email`, `business_id` y `business_slug`. Sin passwords ni metadata.
- `manifest.json`: `created_at`, `project_ref`, `supabase_cli_version`, bytes/SHA-256 de `data.sql` y `users.json`, y `row_counts` de las 10 tablas.

**Frecuencia y retención:** mensual y antes de cambios de esquema o `delete-business`; RPO 30 días. Sin borrado automático: conservar como mínimo la última copia mensual; las anteriores quedan a criterio del operador.

**Verificación:** exit 0; existen los tres archivos; `manifest.json` parsea (`ConvertFrom-Json` en PowerShell); los conteos coinciden con lo esperado; si hay datos, `data.sql` contiene `INSERT INTO` o `COPY` de `"public"` (con o sin comillas).

**Limitaciones:** no incluye imágenes/Storage, schema/RLS/funciones, passwords ni metadata; las rutas de las imágenes pueden quedar colgadas. Los conteos son informativos si hubo escrituras durante el dump: correr en una ventana tranquila.

**Seguridad:** `data.sql` y `users.json` contienen PII; no commitear, restringir su acceso y guardarlos fuera del repo.

### 2. Restauración

Solo se puede volver a un backup manual. Para el remoto se necesita `psql` (o ejecutar `data.sql` desde un contenedor/entorno con PostgreSQL). Para probarlo localmente: levantar el stack (§11), aplicar la migración con `supabase db reset` y cargar el archivo con `docker exec` si no hay `psql`.

1. **Aplicar el esquema** con las migraciones antes de cargar datos: `supabase link --project-ref <nuevo-ref>` y `supabase db push`.
2. **Preparar la base:** el data-only inserta IDs explícitos y no borra datos. Restaurar solo sobre un proyecto nuevo con las 10 tablas vacías; si ya hay filas, hay conflictos de PK/unique y `--single-transaction` revierte todo. Para reemplazar datos existentes, respaldar y vaciar las 10 tablas antes de cargar (el dump incluye los `setval` de secuencias):

   ```sql
   truncate table public.businesses, public.business_memberships, public.business_hours, public.categories, public.products, public.presentations, public.promotions, public.promotion_items, public.option_groups, public.options restart identity cascade;
   ```
3. **Recrear/remappear usuarios** desde `users.json`:
   - **Opción A (recomendada):** crear las cuentas con el **mismo UUID** vía Admin API (`admin.auth.admin.createUser({ id, email })`; el Dashboard y `ops add-member` no permiten fijar el UUID). Así `business_memberships.user_id` sigue válido sin remapeo.
   - **Opción B:** crear cuentas nuevas y, **después de cargar `data.sql`**, remapear por email. Los usuarios con `email: null` (phone-only) no se pueden remapear por email: solo se recuperan in-place o recreándolos con el mismo UUID y el teléfono original (`createUser({ id, phone, phone_confirm: true })`); sin el teléfono, la cuenta se pierde y la membresía queda huérfana.
   - Las passwords no están incluidas: reinvitar o resetear. `users.json` es un mapeo auxiliar, no un backup de Auth. En una restauración in-place (mismo proyecto), `auth.users` sobrevive, pero las tablas de `public` deben estar vacías.
4. **Cargar los datos** con la connection string del **session pooler** por defecto (Dashboard → Settings → Database). La conexión directa solo sirve si la red soporta IPv6 o hay IPv4 add-on (en free la directa es IPv6-only salvo ese add-on). El usuario del session pooler es `postgres.<ref>`, no `postgres`; reemplazá `[YOUR-PASSWORD]` por la password de la base (no por `SUPABASE_SECRET_KEY`) y no la pegues en reportes:

   ```powershell
   psql "<SESSION_POOLER_URL>" --single-transaction -v ON_ERROR_STOP=1 -c "set session_replication_role = replica;" -f "<backup-dir>\data.sql"
   ```

   `session_replication_role = replica` evita que los triggers de FK bloqueen la carga (necesario porque `business_memberships.user_id` referencia `auth.users` y los usuarios se recrean aparte). `--single-transaction` revierte todo el restore si una sentencia falla, sin datos parciales.
5. **Remapear membresías (solo opción B):** con el mapping viejo→nuevo por email, ejecutar por cada usuario remapeado:

   ```sql
   update public.business_memberships set user_id = '<uuid-nuevo>' where user_id = '<uuid-viejo>';
   ```
6. **Verificar membresías huérfanas:** la consulta debe devolver 0 filas.

   ```sql
   select m.user_id, m.business_id from public.business_memberships m left join auth.users u on u.id = m.user_id where u.id is null;
   ```
7. **Verificar conteos y RLS:** comparar las 10 tablas contra `manifest.json` y confirmar que tengan RLS y las policies de la migración. `npm run test:db` asume base limpia e IDs fijos: correrlo sobre un `supabase db reset` limpio, no sobre una base restaurada con datos.

   ```sql
   select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relrowsecurity order by relname;
   select policyname, cmd, roles from pg_policies where schemaname = 'public' order by tablename, policyname;
   ```
8. **Nuevo proyecto:** actualizar `.env` con `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `PUBLIC_SUPABASE_URL` y `PUBLIC_SUPABASE_PUBLISHABLE_KEY` del proyecto restaurado; verificar con `npm run ops -- list` que apunte al ref nuevo y volver a buildear/redeployar los sitios y el panel (§10, docs/arquitectura.md §21).
9. **Reconfigurar Auth en el proyecto nuevo:** el backup manual no incluye la configuración de Auth. En Authentication:
   - **URL Configuration:** Site URL `https://rapicarta-admin.pages.dev`; Redirect URLs `https://rapicarta-admin.pages.dev/accept-invite`, `http://localhost:4321/accept-invite`, `https://rapicarta-admin.pages.dev/reset-password` y `http://localhost:4321/reset-password`.
   - **SMTP:** configurar Maileroo (§3) para enviar invitaciones y recuperaciones a destinatarios fuera del team.
   - **Email Templates:** recrear las plantillas actuales (Invite y Recovery; ver §3) con `{{ .ConfirmationURL }}`.
   - **Password settings:** `Require current password when updating` activo y mínimo 8.
   - **ADMIN_URL** del `.env` debe coincidir con el dominio del panel y estar en Redirect URLs.

   Una restauración **in-place** al mismo proyecto no necesita este paso: `auth.users` y la configuración de Auth sobreviven.

Las imágenes/Storage no se restauran: las rutas pueden quedar colgadas. Tampoco se recuperan passwords ni metadata de Auth.

### 3. Alta de negocio

```bash
npm run ops -- provision --slug pizzeria-maria --name "Pizzeria Maria" --email maria@dominio.com --whatsapp +5491122334455 --instagram pizzeriamaria
```

- Idempotente; usa **invitación por email** salvo `--password`. La invitación redirige a `<ADMIN_URL>/accept-invite`, donde el invitado define su contraseña.
- `--password` solo aplica a usuarios nuevos: si el email ya existe, `provision` falla antes de actualizar el negocio o invitar; la contraseña no se cambia (usá `reset-password`, §5).
- Un usuario existente se reutiliza **sin enviar email**; si existe pero no confirmó, reenviarlo con `resend-invite` (§5).
- Una membresía por usuario: si el email ya pertenece a **otro** negocio, `provision` falla con el slug actual antes de crear o actualizar el negocio destino y no envía email; si ya es miembro del negocio destino, actualiza el negocio y no envía email.
- El slug es el identificador público y **no se renombra**; las invitaciones tienen rate limits en free.
- Después del provision, fijar la URL del sitio que alimenta el QR del panel (docs/arquitectura.md §17):
  `npm run ops -- update-business --slug pizzeria-maria --site-url https://pizzeriamaria.com`

**Configuración del dashboard (una vez):**

- Authentication → URL Configuration:
  - **Site URL:** `https://rapicarta-admin.pages.dev`.
  - **Redirect URLs:** `https://rapicarta-admin.pages.dev/accept-invite`, `http://localhost:4321/accept-invite`, `https://rapicarta-admin.pages.dev/reset-password` y `http://localhost:4321/reset-password` (las cuatro, obligatorias).
- `ADMIN_URL` del `.env` y la URL resultante deben estar en la allow-list; si `redirectTo` no está, Supabase cae al Site URL **sin error**.
- La recuperación de contraseña pide `redirectTo = <origen>/reset-password`: un marcador `carta:pending-auth` (`kind: recovery`) en `localStorage` y el gate cubren el caso en que el link caiga en otra página o en otra pestaña. **El gate es client-side y evitable; no reemplaza la allow-list.** El marcador `kind: invite` redirige a `/accept-invite` desde el panel (y desde `/login` si hay sesión); si ambos marcadores coexisten, `recovery` tiene prioridad.
- Authentication → Email Templates → **Invite** (asunto y cuerpo en español):

```html
Asunto: Invitación al panel de RapiCarta
<h2>Invitación al panel de RapiCarta</h2>
<p>Te invitaron a administrar tu negocio en RapiCarta.</p>
<p><a href="{{ .ConfirmationURL }}">Crear mi contraseña</a></p>
<p>El enlace vence en 1 hora. Si no esperabas esta invitación, ignorá este email.</p>
```

- Authentication → Email Templates → **Recovery** (asunto y cuerpo en español):

```html
Asunto: Restablecer la contraseña de RapiCarta
<h2>Restablecer contraseña</h2>
<p>Recibimos una solicitud para restablecer la contraseña de tu cuenta.</p>
<p><a href="{{ .ConfirmationURL }}">Elegir nueva contraseña</a></p>
<p>El enlace vence en 1 hora. Si no lo pediste, ignorá este email.</p>
```

**SMTP (Maileroo):**

- En Maileroo: dominio verificado y una **SMTP Account**; host `smtp.maileroo.com`, puerto `587` (STARTTLS) o `465` (SSL/TLS); usuario = dirección completa de la cuenta SMTP; password = credencial SMTP.
- En Supabase → Authentication → SMTP: habilitar **Custom SMTP**, cargar host/puerto/usuario/password y un sender email del dominio verificado; sender name `RapiCarta`.
- En Authentication → Rate Limits: el `2/hora` es del SMTP integrado. Con Maileroo, subir `email_sent` a un valor razonable (por ejemplo 30/hora).
- Verificar SPF/DKIM/DMARC del dominio en Maileroo. Probar con un email que **no** sea del team: `ops resend-invite` y “olvidé mi contraseña”.
- La password SMTP va solo en el dashboard de Supabase; no en `.env`, `PUBLIC_*` ni el repo.

### 4. Baja de negocio

```bash
npm run ops -- delete-business --slug <slug> --yes
```

- **Irreversible**: datos + carpetas de imágenes + cuentas Auth (solo las sin otras membresías).
- Requiere `--yes`. Exportar backup antes si el negocio tiene valor.

### 5. Miembros

```bash
npm run ops -- add-member --slug <slug> --email <email> [--password <pass>]
npm run ops -- resend-invite --email <email>
npm run ops -- remove-member --slug <slug> --email <email>
npm run ops -- reset-password --email <email>
```

- `resend-invite` solo aplica a usuarios **no confirmados**; si ya confirmó su cuenta, falla y hay que usar `reset-password`.
- `--password` en `add-member` solo aplica a usuarios nuevos: si el email ya existe, el comando falla antes de invitar o agregar la membresía; usá `reset-password` para cambiar la contraseña.
- `npm run ops -- list --pending-invites` lista las invitaciones sin confirmar (`invited_at` presente y `email_confirmed_at` vacío) con email, negocio, `invited_at` y `last_sign_in_at`; `--slug` filtra por negocio y no se combina con `--panel-due`. Sin pendientes imprime “No hay invitaciones pendientes”.
- Una membresía por usuario: `add-member` con un email que ya pertenece a **otro** negocio falla con el slug actual, sin invitar ni agregar; si ya es miembro de ese negocio, es idempotente y no envía email.
- Para mover un usuario: `remove-member --slug <anterior> --email <email>` y luego `add-member --slug <nuevo> --email <email>`.
- El enlace vence en 1 hora. Con el SMTP integrado el límite es 2 emails por hora; con Maileroo aplica el límite que configures en Auth (§3). No reenviar "por las dudas".

### 6. GC de huérfanos (imágenes)

`npm run ops -- gc-images` lista las imágenes de `product-images` sin referencia en la base (`products.image_path`, `businesses.logo_path`), con ≥ 48 h de antigüedad. Dry-run por defecto; `--yes` las borra.

- El set referenciado suma, por cada `products.image_path`, la ruta original y su variante `card` derivada (`...-card.<ext>`); los logos no tienen variante. Ambas variantes de un producto referenciado quedan protegidas.
- Enumera el bucket y lo compara contra las rutas referenciadas; el borrado va por Storage API (lotes). Cubre también archivos fuera de carpetas de negocio.
- Usa `SUPABASE_URL` + `SUPABASE_SECRET_KEY`; no requiere secretos extra.

### 7. Salud

- `npm run ops -- list` → inventario de negocios.
- `supabase db push` → no debe detectar migraciones pendientes en estado estable.
- Revisar advisors de seguridad (RLS) periódicamente (docs/arquitectura.md §6).
- Sin error tracking ni herramientas de uptime (el cron de keep-alive no monitorea ni alerta: solo evita la pausa del free tier por inactividad).

**Keep-alive (cron externo).** El proyecto free se pausa por inactividad; un job de cron-job.org hace `GET https://yfpwlcagoblbkvhtmmso.supabase.co/rest/v1/businesses?select=slug&limit=1` cada 13 minutos con las cabeceras `apikey` y `Authorization: Bearer` de la **publishable key** (jamás la secret; verificar que la clave configurada empiece con `sb_publishable_`). No es monitoreo: no alerta, solo evita la pausa. Si el proyecto aparece pausado, reactivarlo en el dashboard y revisar el último run del job. Verificación: "Run now" en cron-job.org → 200 y un array con un slug; o `curl` con la publishable key. El job no está versionado; si se pierde, recrearlo con estos datos.

### 8. Salud de límites (uso razonable)

Límites free (globales, compartidos): **500 MB de base** (límite duro: read-only al superarlo), **5 GB cached + 5 GB uncached de egress/mes (independientes)**, **1 GB de storage**. Las imágenes de Storage consumen la cuota cached. Revisión **mensual manual**:

1. Tamaño de base: `select pg_size_pretty(sum(pg_total_relation_size(c.oid))) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public';` — umbral read-only: 500 MB.
2. Egress y storage: Dashboard de Supabase → Usage (no hay API pública de egress en free).

Escalera de acción: <60 % normal; 60–79 % observar; 80–89 % actuar (GC de huérfanos, re-compresión, avisar al negocio más pesado); ≥90 % avisar y optimizar (sin pausar altas ni subidas); si persiste, evaluar migrar de plan como último recurso (docs/arquitectura.md §20).

### 9. Negocio de desarrollo (demo)

El escaparate `negocio-demo` ("Pizzería Napoli") se crea/actualiza con el seed manual `supabase/seeds/negocio-demo.sql`: negocio, 5 categorías, 28 productos, 69 presentaciones, 6 grupos de opciones, 21 opciones, 4 promociones y 12 turnos. Es idempotente por claves naturales y apunta siempre a `slug = 'negocio-demo'` (nunca por ID). No se auto-ejecuta: no es `supabase/seed.sql`, no está en `[db.seed]` y `supabase start`/`supabase db reset` no lo aplican.

Secuencia:

1. Backup antes de tocar el remoto:

   ```bash
   npm run ops -- backup --out "<carpeta-fuera-del-repo>"
   ```

2. Ejecutar el seed con `psql "<SESSION_POOLER_URL>" --single-transaction -v ON_ERROR_STOP=1 -f supabase/seeds/negocio-demo.sql` o pegar el bloque `DO` completo en MCP/SQL editor. No usar `supabase db reset --remote`.

3. Auth y membresía van aparte con `ops provision` (la primera alta usa `--password`; las re-ejecuciones lo omiten). Usar los mismos valores del seed para no pisar el contenido:

   ```bash
   npm run ops -- provision --slug negocio-demo --name "Pizzería Napoli" --email demo@carta.tests --password '<dev-password>' --whatsapp +5491122334455 --instagram clientedemo
   ```

- `--password` (dev-only) solo aplica en la primera alta y evita los rate limits de invitación por email; con el usuario ya creado, re-ejecutar sin `--password` (se reutiliza sin enviar email) o usar `reset-password` (§5).
- Si `provision` se ejecuta **antes** del seed, el negocio ya existe y el seed no completa `site_url` (solo se setea en el alta). En ese caso: `npm run ops -- update-business --slug negocio-demo --site-url https://rapicarta-demo.pages.dev`. La secuencia recomendada es seed → provision.
- Fotos: **28 de producto + 1 logo**, manuales desde el panel. El seed deja `image_path`/`logo_path` en null en el alta y no los incluye en los updates; re-ejecutarlo no borra fotos ni logo.
- Re-ejecutar el seed vuelve a fijar `name`, `whatsapp` e `instagram` con los valores del fixture; `site_url`, `logo_path` y `panel_access_*` no se tocan.
- Claves naturales: renombrar una categoría/producto/presentación/opción/promoción crea filas nuevas; el seed no borra filas obsoletas (se limpian desde el panel). Reemplaza los items de las promociones y la semana de horarios del demo; el orden de presentaciones por `id` no se reordena en una base existente.
- No aplicar sobre la base local de pgTAP sin `supabase db reset` después: la suite asume base limpia.

### 10. Deploy de sitios (Cloudflare Pages)

Build local + Direct Upload (ADR 0003). La versión de wrangler y los targets viven en `deploy.config.mjs`.

Una vez:

```bash
npx wrangler@4.148.0 login
npx wrangler@4.148.0 pages project create rapicarta-admin --production-branch=main
npx wrangler@4.148.0 pages project create rapicarta-demo --production-branch=main
npx wrangler@4.148.0 pages project create rapicarta --production-branch=main
```

Por publicación (desde la raíz):

```bash
npm run deploy -- admin
npm run deploy -- demo-site
npm run deploy -- landing
```

- Construye el workspace (`astro build`; en los sitios corre el guard de slug en `prebuild`) y publica `dist/`. Si corrés el guard a mano, hacelo desde el directorio de la app (`node ../../scripts/check-site-slug.mjs`): el cross-check con el directorio `site-<slug>` depende del cwd y se saltea invocándolo desde la raíz.
- Rama de producción fija en `deploy.config.mjs` (`--branch=main`); el deploy nunca cae en preview.
- El slug y `PUBLIC_SUPABASE_*` se hornean en el build desde el `.env` raíz; no se configuran env vars en Pages.
- Revertir: dashboard de Cloudflare → Pages → proyecto → Deployments → Rollback.

Orden y convenciones:

- Si hubo cambios de esquema, el orden es: **backup → migración al remoto → deploy**. Primero `npm run ops -- backup --out <dir>`; después aplicar el cambio de esquema al remoto (SQL ad-hoc vía MCP o `supabase db push`; regla fase-dependiente en AGENTS.md); recién entonces `npm run deploy`. Deployar frontends contra un esquema remoto distinto rompe en runtime en la ventana intermedia.
- **Commitear antes de deployar:** el build usa el working tree, no un commit. Si hay cambios sin commitear, `scripts/deploy.mjs` imprime una advertencia (no bloquea) y lo publicado puede no corresponder a ningún commit; el rollback reproducible exige haber commiteado antes.
- **Preflight de slug:** antes del build, cada target con `src/data/site.ts` verifica vía REST anónimo (publishable key del `.env`; sin secretos) que `businesses.slug` exista. Slug inexistente o DB inalcanzable → el deploy aborta pre-build: provisionar el negocio con `ops` (§3; el demo se repone con el seed, §9) y reintentar; `admin` y `landing` no tienen `src/data/site.ts` y no hacen el chequeo. Si la fila trae `site_url`, el mensaje final usa esa URL canónica; si no, el dominio del target: config para `demo-site` (`deploy.config.mjs`) y convención `rapicarta-<slug>.pages.dev` para sitios descubiertos.

### 11. Tests de RLS (Supabase local)

Suite pgTAP en `supabase/tests/database/`. Requiere **Docker Desktop** y RAM suficiente (~7 GB; recomendado 16 GB).

```bash
supabase start      # stack local (Postgres 17)
supabase db reset   # aplica la migración a la base local
npm run test:db     # pgTAP (cada test se revierte)
supabase stop       # apagar al terminar
```

Corre contra el **stack local**, nunca contra el remoto. Al cambiar esquema/policies: repetir `db reset` + `test:db`.

### 12. Onboarding de un sitio de negocio (manual)

Se crea **a mano tomando `apps/demo-site` como referencia** (ADR 0007); no hay scaffold.

1. Alta: `npm run ops -- provision --slug <slug> --name "<nombre>" --email <email> --whatsapp <wa> --instagram <ig>`.
2. Copiar `apps/demo-site` → `apps/site-<slug>`: `package.json` (`@carta/site-<slug>`, deps `@carta/core`/`@carta/ui`/`@supabase/supabase-js`, `prebuild: node ../../scripts/check-site-slug.mjs`), `astro.config.mjs` (`site` + `envDir: '../../'` + bloque `security.csp` que deriva el origin de `PUBLIC_SUPABASE_URL`; ver `apps/demo-site/astro.config.mjs`), `tsconfig.json`, `src/data/site.ts`, `src/styles/theme.css`, `src/lib/{supabase,app}.ts`, `src/layouts/layout.astro`, `src/pages/index.astro`, `public/favicon.svg`, `public/_headers`. Mantener `public/_headers` y el bloque `security.csp` idénticos entre sitios (patrón de hardening por headers + CSP; rollback de una mala policy: dashboard de Cloudflare → Rollback).
3. `src/data/site.ts`: solo `businessSlug`; el dominio de deploy se deriva de `deploy.config.mjs`/convención (`rapicarta-<slug>.pages.dev`), no de `site.ts`.
4. Personalizar `theme.css` (tokens) y markup; `app.ts` usa `bootstrapStorefront` (`@carta/ui`).
5. `npm install`; `npm run check -w @carta/site-<slug>`; `npm run build -w @carta/site-<slug>`.
6. Dominio y deploy: `npm run deploy -- site-<slug>`.

Los `apps/site-*` se descubren por convención (workspace, proyecto `rapicarta-<slug>`, dominio derivado de `deploy.config.mjs`/convención).

### 13. Operación continua (mensual)

Checklist del operador, una vez por mes (y antes de cambios de esquema):

1. **Backup** (§1): `npm run ops -- backup --out <dir>`; verificar `manifest.json`. Storage queda fuera (riesgo aceptado).
2. **Límites** (§8): tamaño de base + egress/storage en el dashboard; aplicar la escalera (docs/arquitectura.md §20).
3. **GC de huérfanos** (§6): `npm run ops -- gc-images` y, si corresponde, `--yes`.
4. **Inventario**: `npm run ops -- list`.
5. **Cobros del panel** (§14): `npm run ops -- list --panel-due`.
6. **Migraciones**: `supabase db push` sin pendientes.
7. **Keep-alive**: en cron-job.org, confirmar que el job sigue activo y con runs exitosos.
8. **Seguridad**: advisors de RLS.

### 14. Cobro y vigencia del acceso al panel

El sitio se cobra una vez; el acceso al panel, aparte, como servicio recurrente (mínimo 6 meses; docs/arquitectura.md §20).

```bash
# Fijar/renovar (rehabilita el panel); --until <fecha> para fecha exacta
npm run ops -- set-panel-access --slug <slug> --months 6

# Vencimientos (detección manual, sin corte automático)
npm run ops -- list --panel-due

# Corte / reanudación (manual; el sitio público no se afecta)
npm run ops -- suspend-panel --slug <slug>
npm run ops -- resume-panel  --slug <slug>
```

`--panel-due` incluye el negocio desde el día de `panel_access_until` (lo muestra como `vence hoy` ese día y como `vencido` después); la fecha no corta el acceso por sí sola. Plazos menores al mínimo se rechazan salvo `--force`. La suspensión la hace cumplir RLS (`private.can_manage`): se bloquean la lectura/escritura autenticada del catálogo y la escritura de imágenes; el panel no se monta y muestra un aviso con WhatsApp y email de soporte; el sitio público no se afecta.

## Notas de seguridad

- `SUPABASE_SECRET_KEY` (rol `service_role`): solo `ops` y este runbook; jamás en frontend, `PUBLIC_*` ni el repo.
- `data.sql` y `users.json` contienen PII; no commitearlos, restringir su acceso y almacenarlos fuera del repo.
- Nunca editar migraciones ya aplicadas; los cambios de esquema van por `supabase db push` (docs/arquitectura.md §8).
