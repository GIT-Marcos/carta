# AGENTS.md — pedidos (Astro + Supabase)

## Estado del proyecto - Siempre leer y tener en cuenta antes de cualquier petición

| Planificación | Desarrollo | Despliegue | Producción |
|------------------------------------------------------|
|               |      X     |            |            |

- **Un solo desarrollador** (el operador). Sin equipo, sin reviewers humanos, sin CI, sin guardias.
- Hoy opera **un negocio de prueba** (`cliente-demo`) y `demo-site`. Escala objetivo: **4 - 12 negocios**, no miles de usuarios ni tráfico masivo.
- Infraestructura: **Supabase plan gratuito** (límite global compartido) y **Cloudflare Pages** estático. **Un solo ambiente**: se desarrolla contra el remoto; no hay staging.
- Fuera de alcance por decisión (README §25): planes/tiers, pagos, analytics, error tracking, uptime tools, UI tests/E2E, backups automáticos.

**Regla de envergadura:** no diseñes para problemas que el proyecto no tiene. Alta disponibilidad, colas, cachés, feature flags, microservicios, orquestación, observabilidad empresarial, migraciones por fases, tests E2E… no corresponden salvo pedido explícito del desarrollador. Ante la duda, dimensioná para el objetico del proyecto.

## Quick Start

```bash
npm install                          # todos los workspaces
npm run hooks:install                # activa el hook pre-commit (una vez por clon)
npm run dev:admin                    # panel central (puerto 4321)
npm run dev:demo-site                # sitio de prueba
npm run build                        # build:admin + build:demo-site
npm run check -w @pedidos/admin      # typecheck de un workspace (idem demo-site, core, ui, ops)
npm run deploy -- admin              # build + Direct Upload a Cloudflare Pages
npm run ops -- <cmd>                 # CLI de tenants (procedimientos en ops/README.md)
npm run test:db                      # pgTAP RLS (requiere stack local Docker)
```

## Estructura

```
apps/
  admin/          @pedidos/admin — panel central (CRUD del catálogo; RLS aísla por negocio)
  demo-site/      @pedidos/demo-site — sitio público de prueba/demostración
  site-<slug>/    @pedidos/site-<slug> — sitios de cliente (se crean a mano desde demo-site, ADR 0007)
packages/
  core/           @pedidos/core — lógica y tipos compartidos (tipos, precios, tags, carrito)
  ui/             @pedidos/ui — estilos y bootstrap de storefront (`bootstrapStorefront`)
ops/              @pedidos/ops — CLI del desarrollador (provision, miembros, panel access, GC)
scripts/          check-site-slug.mjs (guard de build de sitios), pre-commit-check.mjs (hook) y deploy.mjs
.githooks/        hook pre-commit (git core.hooksPath; instalar con npm run hooks:install)
deploy.config.mjs manifiesto de deploy (targets, wrangler, rama de producción)
supabase/         migraciones (fuente de verdad del esquema) y tests de RLS
```

## Entorno

- `PUBLIC_SUPABASE_URL` / `PUBLIC_SUPABASE_PUBLISHABLE_KEY` — cliente (jamás `service_role`).
- `SUPABASE_URL` / `SUPABASE_SECRET_KEY` (`sb_secret_...`) — **solo scripts `ops`**; jamás en frontend ni `PUBLIC_*`.
- `.env` en la raíz, compartido por las apps vía `vite.envDir: '../../'`.

## Convenciones no obvias

- **Seguridad:** RLS es la frontera; el frontend no es confiable (README §6).
- **Aislamiento:** todo dato cuelga de `business_id`; las FK compuestas impiden referencias cruzadas (README §8).
- **Borrado:** físico e irreversible; visibilidad y venta por `is_active`/`is_available`; sin soft-delete (README §11).
- **Validación:** el frontend es solo UX; la integridad la garantiza la DB (README §16).
- **Imports:** `@/*` → `src/*` dentro de cada app (para cruzar directorios en `src`); `./` mismo directorio; lo compartido por paquete (`@pedidos/core`, `@pedidos/ui`), nunca alias hacia `packages/*`; `ops/` es Node ESM con relativos `.js`.
- **Estilos:** CSS nativo, BEM, tokens (`--color-*`, `--space-*`), `@layer base, tokens, components, utilities`; `<style>` scoped en `.astro` (README §14). Sin frameworks de estilos.
- **React/Svelte/Vue** solo si una UI concreta lo justifica.
- **Sitios públicos:** el tenant es una constante de build (`businessSlug` en `src/data/site.ts`); el catálogo se lee en runtime desde el navegador con la publishable key y RLS (README §13, ADR 0006). El slug no se renombra.
- **Migraciones:** existe **una sola** migración (`supabase/migrations/20260925173317_init.sql`); los cambios de esquema se agregan a ese archivo, no se crean migraciones nuevas. Solo el desarrollador aplica (`supabase db push`).

## Proceso de trabajo

### Antes de planear o escribir código

1. **Problematizar primero:** definir el problema y la decisión a tomar (qué conviene, cuándo, por qué), no la solución.
2. Presentar alternativas con trade-offs y una recomendación, y **esperar la decisión del desarrollador**. No planear ni implementar antes de esa decisión.
3. **Buscar casos reales** (web, Context7, MCP de Astro/Supabase) al discutir adopción de prácticas, patrones o herramientas, y evaluar explícitamente si aplican a este proyecto y de qué manera. No recomendar de memoria.
4. Dimensionar según "Estado del proyecto". La mayoría de las tareas no necesita plan.

### Niveles de tarea

- **Chico** (1-2 archivos, sin tocar RLS ni esquema): agente **Build** directo.
- **Riesgoso** (RLS, esquema, multi-archivo, difícil de revertir): agente **plan** → sesión nueva → **Build** → `@reviewer`.
- **Decisión de arquitectura:** ADR en `docs/adr/` (plantilla `template.md`).

### Commits y publicación

Los commits los crea **solo** el agente `committer` (vía `/commit`); el resto de agentes tiene `git commit`/`git push` denegados por permisos. Push: lo ejecuta el desarrollador. Deploy (`npm run deploy`): el agente puede pedirlo, pero requiere aprobación explícita.

### Specs

Solo para features riesgosas y antes de implementar, en `docs/specs/`: **1 página** con problema, boundary (qué NO incluye), entidades/archivos que toca y criterios de aceptación verificables. Se **borra al implementar** (el commit conserva el porqué).

### Verificación (obligatoria)

- Terminar una tarea = correr `npm run check -w @pedidos/<workspace>`.
- Si falla: diagnosticar la causa, **detenerse -> buscar la causa -> informar al desarrollador**. No corregir por cuenta propia (evita loops de escritura y gasto de tokens).
- No hay CI; el hook pre-commit local corre el check de los workspaces afectados (instalar una vez: `npm run hooks:install`). La regla sigue siendo el gate para el agente.

## Desarrollo

- Node ≥ 22.12.0. `esbuild` en allowScripts.
- Nunca instalar dependencias en la raíz: `npm i <pkg> -w @pedidos/<workspace>`.
- **DB remote-only:** el desarrollo corre contra el remoto (migraciones con `supabase link` + `db push`, SQL ad-hoc vía MCP). El stack local (`supabase start`) se usa únicamente para tests de RLS y validación de migraciones (§Testing).
- **Sin seed SQL:** el negocio/usuario de desarrollo se crea con `npm run ops -- provision`; el catálogo se carga desde el panel. Credenciales dev: `demo@pedidos.tests`.
- **Backups:** no hay automáticos en free; exportar con `supabase db dump` (procedimiento en `ops/README.md`).
- **Typecheck:** script `check` por workspace (`astro check` en apps; `tsc --noEmit` en core/ui/ops).
- **Testing:** pgTAP de RLS en `supabase/tests/database/` (pendiente de ejecución); carrito/WhatsApp se prueba manualmente.
- **Accesibilidad:** mínimo manual (teclado, foco visible, alt, labels, semántica); skill `web-design-guidelines` como checklist.
- **Medición:** sin analytics; salud vía `ops/README.md` y dashboard de Cloudflare.

## Tenant Management (ops)

CLI en `ops/`, desde la raíz: `provision`, `add-member`, `remove-member`, `update-business`, `delete-business`, `list`, `reset-password`, `gc-images`, `set-panel-access`, `suspend-panel`, `resume-panel`. Requiere `SUPABASE_URL` + `SUPABASE_SECRET_KEY` en el `.env` raíz (secret key **solo** para `ops`). Procedimientos completos: `ops/README.md`.

## Documentación

- `README.md` — estado actual y decisiones de arquitectura.
- `docs/adr/` — decisiones con contexto, consecuencias y alternativas.
- `ops/README.md` — runbook operativo (backups, tenants, GC, límites, deploy).
- `supabase/migrations/` — fuente de verdad del esquema.
- MCP configurados en `.opencode/opencode.jsonc`: Context7, Astro docs, Supabase, Penpot.
