---
name: writing-plans
description: Úsala para convertir un brief de decisiones aprobado en un plan de implementación ejecutable por otro agente, con tareas verificables y tier de modelo por tarea.
---

# Writing Plans

## Audiencia

El plan lo ejecuta un agente que no vio la conversación de planificación. Va a leer el plan **y** el brief. El plan documenta solo lo que ese agente no puede decidir solo: archivos, nombres, firmas, valores y verificaciones.

## Dónde se guarda

`docs/plans/<slug>.md`, donde `<slug>` = `YYYY-MM-DD-<nombre>` (definido en `AGENTS.md`).

## Header obligatorio

```
# <Feature> — Plan de implementación

**Goal:** [una frase]
**Architecture:** [2-3 frases]
**Tech stack:** [tecnologías]
**Brief:** docs/plans/<slug>-brief.md
**Default model tier:** standard

## Global Constraints
- Fuente canónica: `AGENTS.md`; si una constraint de esta lista diverge, manda `AGENTS.md`.
- RLS es la frontera de seguridad; el frontend no es confiable.
- Todo dato cuelga de `business_id`; las FK compuestas impiden referencias cruzadas.
- `service_role` jamás en frontend ni en `PUBLIC_*`.
- Imports: `@/*` → `src/*`; `./` mismo directorio; compartido por `@pedidos/*`; nunca alias hacia `packages/*`.
- CSS nativo, BEM, tokens (`--color-*`, `--space-*`); sin frameworks de estilos.
- Una sola migración (`supabase/migrations/20260925173317_init.sql`); los cambios se agregan ahí. Solo el desarrollador la aplica.
- Borrado físico; sin soft-delete.
- Sitios públicos: el slug es constante de build y no se renombra.
- Free tier: límites globales compartidos.
- Fuera de alcance: planes/tiers, pagos, analytics, error tracking, E2E, backups automáticos.
- YAGNI: no abstraer sin ≥2 consumidores reales HOY.

## Review Focus
- [5 inputs o failure modes que el brief implica y que la verificación de las tareas no cubre]

## Risks
- [riesgo potencial → mitigación]
```

## Plantilla de tarea

```
### Tarea N: <nombre>

**Files:**
- Create: `ruta/exacta`
- Modify: `ruta/exacta:líneas`
- Test: `ruta/exacta` (si aplica)

**Interfaces:**
- Consumes: [firmas exactas de tareas anteriores]
- Produces: [firmas/nombres/tipos que usan las tareas siguientes]

**Model tier:** light | standard | heavy   (omitir si es standard)

**Dependencies:** [tareas previas, si aplica]

- [ ] **Paso 1:** ...
- [ ] **Paso 2:** ...
- [ ] **Verificación:** comando exacto + resultado esperado
```

## Reglas

- **Una acción chequeable por paso.** "Escribir X", "correr Y", "verificar Z".
- **Right-sizing:** la tarea es la unidad mínima con verificación propia que un reviewer podría rechazar sola. Setup, config y docs se pliegan en la tarea que los necesita.
- **No commits por tarea:** los commits los hace el desarrollador con `/commit` (agente `committer`). El plan puede sugerir un punto de commit al cerrar una etapa.
  El diff de cada tarea se genera con tree hashes (`git write-tree` al iniciar y al cerrar, y `git diff BASE HEAD --output=.opencode/tmp/review/<slug>/task-N.diff`); no hay commits por tarea.
- **Verificación adaptada al proyecto:** `npm run check -w @pedidos/<workspace>`, `npm run build`, SQL/pgTAP manual o prueba en navegador. **No** impongas TDD si no hay test que lo sostenga.
- **Código en el plan:** solo firmas, valores exactos del brief y cuerpos de algoritmos que la firma no determina. Si el plan es más largo que el código que describe, está mal.
- **Prohibido:** `TBD`, "manejar edge cases", "agregar validación apropiada", tipos o funciones que ninguna tarea define.

## Model tier

Colocá el tier por tarea. Rúbrica:

- `light`: 1-2 archivos, pasos con firmas/valores completos, sin flags de riesgo ni integración.
- `standard`: varios archivos, integración, seguir patrones existentes, debugging.
- `heavy`: RLS, esquema/migraciones, auth/seguridad, aritmética de dinero, aislamiento cross-tenant, concurrencia, o brief con huecos.

Empate → `standard`. `heavy` solo con un trigger nombrado. En el header, `Default model tier: standard`; omití el campo en las tareas que usen el default.

**Caveat:** el modelo es por sesión. Si no cambiás entre tareas, corré Build con el tier máximo del plan; si cambiás, el tier por tarea te guía.

## Self-review (obligatorio, sin subagente)

1. **Cobertura del brief:** cada criterio de aceptación apunta a una tarea.
2. **Steps:** cada paso permite escribir exactamente una cosa razonable; sin huecos ni transcripciones.
3. **Consistencia:** nombres, firmas, paths y tipos coinciden entre tareas.
4. **Review Focus:** cada línea tiene una verificación en la tarea dueña.
5. **Proporción:** el plan no es más largo que el código que describe.

Si encontrás un hueco corregí el plan. Si el hueco viene del brief, devolvé `NEEDS_CONTEXT`; no inventes.

## Handoff

El plan se ejecuta en **sesión nueva** con Build. El review es por tarea con `@reviewer`. Al cerrar la feature, el dev borra manualmente brief y plan; el commit conserva el porqué.
