# AGENTS.md — pedidos (Astro + Supabase)

## Quick Start

```bash
# Install deps (all workspaces)
npm install

# Dev servers (pick one; default port 4321)
npm run dev:admin      # panel admin central
npm run dev:demo-site  # sitio de pruebas y demostración

# Build for production (admin y demo-site)
npm run build

# Or build one app
npm run build:admin    # build:demo-site

# Preview (desde la raíz del repo, ej. demo-site)
npm run preview -w @pedidos/demo-site
```

## Architecture Overview

**Stack:** Astro 7 + TypeScript + Supabase (PostgreSQL, Auth, RLS, Storage)

**Key constraints:**
- Multi-tenant: multiple businesses in one PostgreSQL DB, isolated via `business_id` + RLS
- No custom backend API — Supabase client used directly from Astro
- Cart is client-side only (localStorage/sessionStorage), not persisted
- Orders sent via WhatsApp — no payment gateway, no order storage
- Images: Supabase Storage (free plan); tenant derived from `{business_id}/` path + RLS on storage.objects; optimized client-side at upload; no on-the-fly transforms; orphan cleanup periodic (README §18)
- Business model: custom sites (a medida) paid as a service; no subscription plans/tiers; infra on Supabase free tier as a global shared limit (README §20)
- Env/deploy: static SSG builds (admin + sitios a medida), deployed per site (pipeline/script); single prod env; hosting Cloudflare Pages (README §21, ADR 0003)
- Admin: single central app; tenant isolation via RLS
- Sitios a medida (planeado): independent site per client, 1 app/dominio por sitio; the build outputs the shell (branding/SEO) and the catalog is fetched live from the browser (see README §13)
- Monorepo (npm workspaces): `apps/*` + `packages/*` + `ops`; Astro deps live in each app's `package.json`, never at the root

## Project Structure

```
/  (workspace — no es un proyecto Astro)
├── apps/
│   ├── admin/         # @pedidos/admin — panel central (package.json, astro.config.mjs, tsconfig, src/)
│   └── demo-site/     # @pedidos/demo-site — sitio de pruebas y demostración (build propio, dominio propio futuro)
├── packages/
│   └── core/          # @pedidos/core — lógica y tipos compartidos
├── ops/               # @pedidos/ops — CLI del desarrollador para gestión de tenants
└── supabase/          # migraciones (fuente de verdad del esquema, README §8)
```

> `packages/ui` se creará cuando haya ≥2 apps consumidoras (criterio de la checklist).

## Environment

- `PUBLIC_SUPABASE_URL` — Supabase project URL
- `PUBLIC_SUPABASE_PUBLISHABLE_KEY` — publishable key (cliente); jamás `service_role`
- `SUPABASE_URL` — Supabase project URL (solo scripts `ops`; misma URL que `PUBLIC_SUPABASE_URL`, sin el prefijo `PUBLIC_`)
- `SUPABASE_SECRET_KEY` — secret key (`sb_secret_...`; solo scripts `ops`; jamás `PUBLIC_*` ni en el frontend)

`.env` lives at the repo root and is shared by all apps via `vite.envDir: '../../'` in each `astro.config.mjs`.

## Important Conventions

- **Security:** RLS is the security boundary. Frontend is NOT trusted.
- **Data isolation:** Every entity tied to `business_id`. Cross-tenant references prevented by DB constraints.
- **No soft deletes:** borrado físico, definitivo e irreversible; la visibilidad se controla con `is_active`/`is_available` (README §11).
- **Validation:** Frontend for UX only; all integrity enforced in DB.
- **Public IDs:** Businesses use readable `slug` as public identifier (DB/admin); each site is identified by its own domain, not by slug path. Not a security mechanism.
- **Sitios públicos:** cada sitio carga su tenant como constante de build (`businessSlug` en `src/data/site.ts`) y scopea el catálogo por `business_id` (ADR 0006); se crean manualmente tomando `demo-site` como referencia, con guard de build y la orquestación compartida `bootstrapStorefront` (ADR 0007). Apps/workspaces: `apps/site-<slug>` / `@pedidos/site-<slug>`; identidad en `site.ts` (`businessSlug` + `domain`); deploy por convención.
- **Imports:** `@/*` → `src/*` en las apps Astro. `./` solo para el mismo directorio; `@/` para cruzar directorios dentro de `src`. Lo compartido entre apps se importa por nombre de paquete (`@pedidos/core`), nunca con alias ni hacia `packages/*`. `ops/` queda fuera (Node ESM, imports relativos `.js`).

## Development Notes

- Node ≥22.12.0 required
- `esbuild` allowScripts enabled
- Monorepo: never install deps at the root (e.g. `npm i astro`) — always `npm i <pkg> -w @pedidos/<app>`
- **DB workflow remote-only** (máquina 8 GB; el stack local de Supabase exige 7 GB de RAM para Docker): migraciones vía CLI sin `supabase start` (`link` + `db push`) y SQL ad-hoc vía MCP. No hay seed SQL: el negocio/usuario de desarrollo se crea con `npm run ops -- provision` (ver Tenant Management). Excepción: los **tests de RLS** correrán en el **stack local (Docker)** cuando haya RAM (hoy pendientes); el workflow de dev sigue remote-only.
- **Backups:** en plan gratuito no hay backups automáticos ni PITR; exportar periódicamente con `supabase db dump` (fuera del proveedor). Los objetos de Storage no están en los backups de DB (README §22).
- **Credenciales dev:** `demo@pedidos.tests` (cliente ficticio persistente) se crea con `npm run ops -- provision --slug cliente-demo --name "Cliente Demo" --email demo@pedidos.tests --password '<dev-password>' --whatsapp +5491122334455 --instagram clientedemo`. El catálogo de prueba se carga desde el panel admin (no hay seed SQL).
- **Typecheck:** cada workspace tiene script `check` (`astro check` en las apps, `tsc --noEmit` en ops). No hay scripts de test/lint configurados aún.
- **Testing (decisión):** suite de RLS (pgTAP) en `supabase/tests/database/`, ejecutada con `npm run test:db` contra el **stack local de Supabase (Docker)**; implementada pero pendiente de ejecución hasta ampliar RAM. La lógica del carrito/WhatsApp se testea manualmente. Sin UI tests ni E2E ni CI por ahora.
- **Accesibilidad (decisión):** nivel mínimo manual (teclado, foco visible, alt, labels, semántica) en sitio y admin; verificación manual del desarrollador (skill `web-design-guidelines` como checklist); sin WCAG AA formal por ahora (README §14).
- **Medición (decisión):** sin analytics por ahora (se evalúa cuando haya tráfico real); observabilidad = validación de health de sitios y DB vía `ops/README.md` (salud y límites); sin error tracking (Sentry) ni uptime tools por ahora (README §25).
- React/Svelte/Vue only if a specific UI justifies it

## Tenant Management (ops)

Solo el desarrollador crea/gestiona negocios. CLI en el workspace `ops/` (`@pedidos/ops`), ejecutable desde la raíz:

```bash
# Alta completa de negocio (idempotente; usa invitación por email salvo --password)
npm run ops -- provision --slug pizzeria-maria --name "Pizzeria Maria" --email maria@dominio.com --whatsapp +5491122334455 --instagram pizzeriamaria

npm run ops -- add-member --slug <slug> --email <email> [--password <pass>]
npm run ops -- remove-member --slug <slug> --email <email>
npm run ops -- update-business --slug <slug> [--name <n>] [--whatsapp <w>] [--instagram <i>]
npm run ops -- delete-business --slug <slug> --yes        # irreversible; borra datos + cuentas Auth sin otras membresías
npm run ops -- list [--slug <slug>]
npm run ops -- reset-password --email <email>
npm run ops -- setup-vault   # crea/actualiza secrets de Vault del GC de imágenes (storage_service_url/key)
```

- Requiere `SUPABASE_URL` + `SUPABASE_SECRET_KEY` en el `.env` raíz. La secret key (`sb_secret_...`) **solo** para `ops`; jamás en frontend ni `PUBLIC_*`.
- `setup-vault`: requiere la migración aplicada (función `set_storage_secret`) y las credenciales en `.env`; idempotente (si la secret key rota, se vuelve a correr y actualiza).
- Necesita la migración de DB aplicada (`supabase db push`) — columnas `whatsapp`/`instagram`, policy `members update own business` y función `delete_business`.
- **Etapa temprana: existe una única migración (`supabase/migrations/20260925173317_init.sql`). Los cambios de esquema se agregan a ese archivo; NO se crean migraciones nuevas.** El desarrollador es el único que aplica los cambios al remoto. El slug es el identificador público y no se renombra; email de invitación con rate limits en plan gratuito.
- Procedimientos detallados (backup/restauración, GC, salud): ver `ops/README.md` (runbook).

## Styling Strategy

Convenciones de implementación (decisiones de arquitectura en `README.md` §14).

**CSS nativo** — sin Tailwind, CSS-in-JS ni preprocesadores.
- **BEM** para nomenclatura de componentes (`.card__title`, `.btn--primary`)
- **Design tokens** como variables CSS (`--color-primary`, `--space-4`); nunca valores hardcodeados
- **`@layer`** (`base`, `tokens`, `components`, `utilities`) para cascada predecible
- **Scoping**: `<style>` en `.astro` (scoped por defecto); `is:global` solo para estilos globales

Estructura por app: `src/styles/{global.css, tokens.css, components/, utilities.css}`
- `global.css`: reset + orden de `@layer` + imports
- `tokens.css`: design tokens como variables CSS (`:root`)
- `components/`: estilos compartidos de la app
- `utilities.css`: helpers

Estilos compartidos entre ≥2 apps → `packages/ui` (criterio de la checklist de arquitectura).

## MCP Servers (opencode)

Configured in `.opencode/opencode.jsonc`:
- Context7 (library docs)
- Astro docs
- Supabase (requires `MCP_URL_SUPABASE_PEDIDOS` env)

## Documentation

Índice completo: `docs/README.md` (mapa pregunta → documento).

- `README.md` — estado actual y decisiones de arquitectura (≈600 líneas).
- `docs/adr/` — decisiones de arquitectura en detalle (contexto, consecuencias, alternativas).
- `ops/README.md` — runbook operativo (backups, ciclo de vida de tenants, GC de imágenes).
- `docs/specs/` — design docs descartables para features riesgosas (se borran al implementar).
- `supabase/migrations/` — fuente de verdad del esquema.

## Reference

Full architecture decisions in `README.md` (≈600 lines covering data model, auth, promotions, cart flow, etc.)
