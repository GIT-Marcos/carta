# AGENTS.md — carta (Astro + Supabase)

## Estado del proyecto - Siempre leer y tener en cuenta antes de cualquier petición

| Planificación | Desarrollo | Despliegue | Producción |
|------------------------------------------------------|
|               |      X     |            |            |

- **Un solo desarrollador** (el operador). Sin equipo, sin reviewers humanos, sin CI, sin guardias.
- Hoy opera **un negocio de prueba** (`negocio-demo`) y `demo-site`. Escala objetivo: **4 - 12 negocios**, no miles de usuarios ni tráfico masivo.
- Infraestructura: **Supabase plan gratuito** (límite global compartido) y **Cloudflare Pages** estático. **Un solo ambiente**: se desarrolla contra el remoto; no hay staging.
- Fuera de alcance por decisión (docs/arquitectura.md §25): planes/tiers, pagos, analytics, error tracking, uptime tools, UI tests/E2E, backups automáticos.

**Regla de envergadura:** no diseñes para problemas que el proyecto no tiene. Alta disponibilidad, colas, cachés, feature flags, microservicios, orquestación, observabilidad empresarial, migraciones por fases, tests E2E… no corresponden salvo pedido explícito del desarrollador. Ante la duda, dimensioná para el objetico del proyecto.

## Quick Start

```bash
npm install                          # todos los workspaces
npm run hooks:install                # activa el hook pre-commit (una vez por clon)
npm run dev:admin                    # panel central (puerto 4321)
npm run dev:demo-site                # sitio de prueba
npm run dev:landing                  # landing comercial
npm run build                        # build:admin + build:demo-site + build:landing
npm run check -w @carta/admin      # typecheck de un workspace (idem demo-site, landing, core, ui, ops)
npm run deploy -- admin              # build + Direct Upload a Cloudflare Pages
npm run ops -- <cmd>                 # CLI de negocios (procedimientos en ops/README.md)
npm run test:db                      # pgTAP RLS (requiere stack local Docker)
npm run test -w @carta/core          # tests unitarios de core (también corre el hook)
```

## Estructura

```
apps/
  admin/          @carta/admin — panel central (CRUD del catálogo; RLS aísla por negocio)
  demo-site/      @carta/demo-site — sitio público de prueba/demostración
  landing/        @carta/landing — landing comercial pública (estática, sin datos ni env)
  site-<slug>/    @carta/site-<slug> — sitios de negocio (se crean a mano desde demo-site, ADR 0007)
packages/
  core/           @carta/core — lógica y tipos compartidos (tipos, precios, tags, carrito)
  ui/             @carta/ui — estilos y bootstrap de storefront (`bootstrapStorefront`)
ops/              @carta/ops — CLI del desarrollador (provision, miembros, panel access, GC)
scripts/          check-site-slug.mjs (guard de build de sitios), pre-commit-check.mjs (hook) y deploy.mjs
.githooks/        hook pre-commit (git core.hooksPath; instalar con npm run hooks:install)
deploy.config.mjs manifiesto de deploy (targets, wrangler, rama de producción)
supabase/         migraciones (fuente de verdad del esquema) y tests de RLS
```

## Entorno

- `PUBLIC_SUPABASE_URL` / `PUBLIC_SUPABASE_PUBLISHABLE_KEY` — cliente (jamás `service_role`).
- `SUPABASE_URL` / `SUPABASE_SECRET_KEY` (`sb_secret_...`) — **solo scripts `ops`**; jamás en frontend ni `PUBLIC_*`.
- `ADMIN_URL` — **solo scripts `ops`**: URL pública del panel sin barra final (en producción `https://rapicarta-admin.pages.dev`); jamás `PUBLIC_*` ni en el bundle del admin.
- `.env` en la raíz, compartido por las apps vía `vite.envDir: '../../'`.

## Convenciones no obvias

- **Seguridad:** RLS es la frontera; el frontend no es confiable (docs/arquitectura.md §6).
- **Aislamiento:** todo dato cuelga de `business_id`; las FK compuestas impiden referencias cruzadas (docs/arquitectura.md §8).
- **Borrado:** físico e irreversible; visibilidad y venta por `is_active`/`is_available`; sin soft-delete (docs/arquitectura.md §11).
- **Validación:** el frontend es solo UX; la integridad la garantiza la DB (docs/arquitectura.md §16).
- **Imports:** `@/*` → `src/*` dentro de cada app (para cruzar directorios en `src`); `./` mismo directorio; lo compartido por paquete (`@carta/core`, `@carta/ui`), nunca alias hacia `packages/*`; `ops/` es Node ESM con relativos `.js`. La dirección es solo apps→packages (`packages/*` nunca importa de `apps/*` ni de `ops/*`); se verifica en `check` con `rootDir` en `packages/*/tsconfig.json`.
- **Imágenes:** producto = `full` (ruta en la DB; se usa en el detalle) + `card` derivada `...-card.<ext>` (tarjetas y promociones, con fallback a `full`); el logo es una imagen única ≤ 512 px, sin card; `gc-images` protege y limpia ambas variantes del producto (docs/arquitectura.md §18).
- **Estilos:** CSS nativo, BEM, tokens (`--color-*`, `--space-*`), `@layer base, tokens, components, utilities`; `<style>` scoped en `.astro` (docs/arquitectura.md §14). Sin frameworks de estilos.
- **React/Svelte/Vue** solo si una UI concreta lo justifica.
- **Sitios públicos:** el negocio es una constante de build (`businessSlug` en `src/data/site.ts`); el catálogo se lee en runtime desde el navegador con la publishable key y RLS (docs/arquitectura.md §13, ADR 0006). El slug no se renombra; excepción: el demo `negocio-demo`, que no tiene URLs públicas que preservar.
- **Migraciones:** regla fase-dependiente. **Desarrollo (fase actual):** existe **una sola** migración (`supabase/migrations/20260925173317_init.sql`) y puede editarse (espejo del esquema); los cambios se agregan a ese archivo, no se crean migraciones nuevas. Solo el desarrollador aplica; al remoto va por SQL ad-hoc (MCP) o con `supabase migration repair --status reverted 20260925173317` + `supabase db push` (re-aplica TODO el archivo; asumir tolerancia de re-ejecución en dev). **Advertencia:** una vez registrado el push, una init editada exige ese ritual de re-aplicación. **Producción:** la init se congela definitivamente; todo cambio nuevo va en migraciones incrementales (`supabase migration new`), push incremental y `db pull` para capturar cambios hechos por dashboard/MCP. Antes de cada `db push` al remoto: backup reglamentario (`npm run ops -- backup`).

## Proceso de trabajo

### Antes de planear o escribir código

1. **Problematizar primero:** definir el problema y la decisión a tomar (qué conviene, cuándo, por qué), no la solución.
2. Presentar alternativas con trade-offs y una recomendación, y **esperar la decisión del desarrollador**. No planear ni implementar antes de esa decisión.
3. **Buscar casos reales** (web, Context7, MCP de Astro/Supabase) al discutir adopción de prácticas, patrones o herramientas, y evaluar explícitamente si aplican a este proyecto y de qué manera. No recomendar de memoria.
4. Dimensionar según "Estado del proyecto". La mayoría de las tareas no necesita plan.

### Niveles de tarea

- **Chico** (1-2 archivos, sin tocar RLS ni esquema): agente **Build** directo.
- **Estética acotada (sitio o admin)** (colores, tipografía, tratamientos CSS en ≤2 archivos del sitio o de `apps/admin`, sin tocar geometría congelada, RLS/esquema, comportamiento ni plataforma): tarea **chica → Build directo**, sin brief ni plan. No habilita rediseños no pedidos.
- **Riesgoso** (RLS, esquema, multi-archivo, difícil de revertir): flujo de abajo.
- **Decisión de arquitectura:** ADR en `docs/adr/` (plantilla `template.md`).

### Flujo riesgoso (adaptado de Superpowers)

1. **Sesión A — project-planner**: carga la skill `brainstorming`, problematiza, presenta alternativas con trade-offs y espera la decisión. Con la decisión tomada escribe el brief en `docs/plans/<slug>-brief.md` (absorbe la spec: problema, boundary, alternativas, decisión, anti-goals, restricciones, criterios de aceptación y arquitectura).
2. **Handoff manual**: `plan-writer` no se invoca automáticamente por ningún agente; solo lo invoca el dev. Termina indicando `@plan-writer docs/plans/<slug>-brief.md`. El writer corre en contexto aislado y solo escribe en `docs/plans/`.
3. **Sesión B — Build (nueva)**: lee el plan y el brief, implementa tarea por tarea. Nunca cambiar planner↔Build en la misma sesión.
4. **Review por tarea**: con la tarea terminada, Build genera el diff sin commits:
   - Al iniciar: `git add -A && git write-tree` → BASE.
   - Al cerrar: `git add -A && git write-tree` → HEAD; `git diff BASE HEAD --output=.opencode/tmp/review/<slug>/task-N.diff`.

   `git add -A` solo stagea; el diff entre árboles aísla la tarea. Build invoca `@reviewer` con brief + diff + constraints + Review Focus + tier. Si hay `spec ❌`, Critical o Important: **una** ronda de fix y re-review acotado; si sigue abierto, escala al desarrollador. Los Minor se reportan y no bloquean.
5. **Cierre**: el dev borra manualmente `docs/plans/<slug>*` y `.opencode/tmp/review/<slug>/` **antes** de ejecutar `/commit`; el porqué va en el mensaje del commit.

Las tareas chicas no escriben brief ni plan.

### Aislamiento de contexto

- Los agentes primarios comparten sesión: cambiar de planner a Build con Tab **no** borra el historial. Por eso el flujo riesgoso usa sesiones separadas.
- Los subagentes (`@reviewer`, `@plan-writer`, `@supabase`, `explore`) corren en sesión hija limpia. Se les pasa **rutas de archivo**, nunca historial ni resúmenes conversacionales.
- Delegación automática (`task`): `Build` → `reviewer`, `supabase`, `explore`; `plan` → `explore`, `supabase`; `project-planner` → `explore`; el resto no invoca subagentes.
- Invocación manual (solo dev): `plan-writer` y `reviewer` desde sesiones `build`, `plan` o `project-planner`. `plan-writer` nunca se invoca automáticamente; `reviewer` solo automáticamente por `Build`. El harness no restringe el `@` manual por agente.

### Modelos por tier

El plan declara `Model tier: light | standard | heavy` por tarea (default `standard`):

- `light`: 1-2 archivos, pasos con firmas/valores completos, sin flags de riesgo.
- `standard`: varios archivos, integración, patrones existentes, debugging.
- `heavy`: RLS, esquema/migraciones, auth/seguridad, dinero, cross-tenant, concurrencia o brief con huecos.

Empate → `standard`. El modelo es por sesión: si no cambiás entre tareas, corré Build con el tier máximo del plan. El modelo de `@reviewer` lo elige el desarrollador según la complejidad de la implementación; no está fijado en config y hereda el de Build si no se cambia.

### Commits y publicación

El **dev** es el único que inicia y confirma un commit. El agente `committer` solo ejecuta `git commit` después de esa confirmación explícita (vía `/commit`); ningún otro agente commitea. `git commit`/`git push` están denegados por permisos para el resto. Push: lo ejecuta el desarrollador. Deploy (`npm run deploy`): el agente puede pedirlo, pero requiere aprobación explícita.

### Specs y planes

Solo para features riesgosas. El **brief** de `docs/plans/` absorbe la spec: **1 página** con problema, boundary (qué NO incluye), alternativas descartadas, decisión, anti-goals y criterios de aceptación verificables. El plan de implementación vive al lado (`docs/plans/<slug>.md`) y lo escribe `@plan-writer`. `<slug>` = `YYYY-MM-DD-<nombre>`. Brief, plan y `.opencode/tmp/review/<slug>/` los **borra el dev manualmente antes de `/commit`** (el commit conserva el porqué). No se usa `docs/specs/`.

### Verificación (obligatoria)

- Terminar una tarea = correr `npm run check -w @carta/<workspace>`.
- Si falla: diagnosticar la causa, **detenerse -> buscar la causa -> informar al desarrollador**. No corregir por cuenta propia (evita loops de escritura y gasto de tokens).
- No hay CI; el hook pre-commit local corre el check de los workspaces afectados y los tests unitarios de `@carta/core` cuando el commit los toca (instalar una vez: `npm run hooks:install`). La regla sigue siendo el gate para el agente.
- Tareas riesgosas: el gate es `@reviewer` por tarea (spec + calidad). Sin `Approved` (o decisión explícita del desarrollador tras el escalado) no se pasa a la siguiente tarea.

## Desarrollo

- Node ≥ 22.12.0. `esbuild` en allowScripts.
- Nunca instalar dependencias en la raíz: `npm i <pkg> -w @carta/<workspace>`.
- **DB remote-only:** el desarrollo corre contra el remoto (migraciones con `supabase link` + `db push`, SQL ad-hoc vía MCP). El stack local (`supabase start`) se usa únicamente para tests de RLS y validación de migraciones (§Testing).
- **Seed manual del demo:** `supabase/seeds/negocio-demo.sql` crea/actualiza el negocio `negocio-demo` ("Pizzería Napoli") y su catálogo por slug, de forma idempotente; no se auto-ejecuta (no es `supabase/seed.sql` ni `[db.seed]`). Backup antes del remoto, nunca `db reset --remote` y `supabase db reset` antes de `npm run test:db` si se aplicó en local. Fotos/logo se suben desde el panel (el seed no las toca); Auth/membresía sigue con `npm run ops -- provision` (credenciales dev: `demo@carta.tests`).
- **Backups:** no hay automáticos en free; `npm run ops -- backup --out <dir>` (data-only + users.json + manifest; ver `ops/README.md §1`).
- **Typecheck:** script `check` por workspace (`astro check` en apps; `tsc --noEmit` en core/ui/ops).
- **Testing:** unit: suite en `packages/core/test/` (`npm run test -w @carta/core`; también la corre el hook pre-commit al tocar core). pgTAP de RLS en `supabase/tests/database/` (suite ejecutada 2026-12-10: 141/141 PASS en stack local; al cambiar esquema o policies: `supabase db reset` + `npm run test:db`); carrito/WhatsApp se prueba manualmente.
- **Accesibilidad:** mínimo manual (teclado, foco visible, alt, labels, semántica); skill `web-design-guidelines` como checklist.
- **Medición:** sin analytics; salud vía `ops/README.md` y dashboard de Cloudflare.

## Gestión de negocios (ops)

CLI en `ops/`, desde la raíz: `provision`, `add-member`, `resend-invite`, `remove-member`, `update-business`, `delete-business`, `list`, `reset-password`, `gc-images`, `backup`, `set-panel-access`, `suspend-panel`, `resume-panel`. Requiere `SUPABASE_URL` + `SUPABASE_SECRET_KEY` en el `.env` raíz (secret key **solo** para `ops`). Procedimientos completos: `ops/README.md`.

## Documentación

- `README.md` — punto de entrada humano (qué es, quién lo usa, stack, estructura, quick start y mapa de documentación).
- `docs/arquitectura.md` — decisiones de arquitectura (secciones §1–§25).
- `docs/adr/` — decisiones con contexto, consecuencias y alternativas.
- `docs/plans/` — briefs y planes de features riesgosas (se borran al cerrar).
- `ops/README.md` — runbook operativo (backups, negocios, GC, límites, deploy).
- `supabase/migrations/` — fuente de verdad del esquema.
- `.opencode/agent/` — agentes: `project-planner`, `plan-writer`, `reviewer`, `committer`, `supabase`.
- `.opencode/command/` — comandos slash (`/commit`, `/db-reset`).
- `.agents/skills/` — skills (`brainstorming`, `writing-plans`, Astro, Supabase, etc.).
- `.opencode/opencode.jsonc` — permisos de delegación y MCP.
- `.opencode/tmp/` — diffs transitorios de review (gitignored).
- MCP configurados en `.opencode/opencode.jsonc`: Context7, Astro docs, Supabase, Penpot.
