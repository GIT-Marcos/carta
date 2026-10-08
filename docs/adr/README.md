# Registro de decisiones de arquitectura (ADR)

Los ADR documentan **decisiones de arquitectura significativas**: contexto, decisión, consecuencias y alternativas descartadas. Su propósito es que una decisión pueda ser **cuestionada o revertida con información**, no con opiniones.

## Cuándo escribir un ADR

- Una decisión significativa, costosa de revertir o que afecta a todo el sistema (multi-tenant, seguridad, hosting, storage).
- Una decisión **en revisión** (los pendientes de README §25, cuando se resuelvan).
- Una decisión existente **cuando se revise o se toque** — no se fabrican ADRs retroactivos para decisiones ya estabilizadas que nadie va a cuestionar.

## Cuándo NO escribir un ADR

- Detalles triviales, decisiones reversibles baratas o convenciones de estilo (eso va en AGENTS.md).
- Pendientes sin decisión tomada (eso va en README §25 como `**POR DEFINIR**`).

## Proceso

1. Copiar `template.md` → `NNNN-titulo-corto.md` (cero-padded, orden cronológico).
2. Completar los 5 bloques de la plantilla.
3. Estado inicial: `propuesto`. Al aceptarse: `aceptado`.
4. Indexar el ADR en la tabla de abajo.
5. Si el ADR reemplaza a otro, marcarlo con `supercede` en el front matter y `reemplazado-por` en el ADR anterior.

## Estados

- `propuesto` — en discusión, aún no es decisión vigente.
- `aceptado` — decisión vigente.
- `obsoleto` — ya no aplica (sin reemplazo directo).
- `reemplazado` — superado por otro ADR (indicar cuál).

## Índice

| ADR | Título | Estado | Fecha |
|---|---|---|---|
| [0001](./0001-multi-tenant-single-db-rls.md) | Multi-tenant en una única base con RLS | aceptado | 2026-09-30 |
| [0002](./0002-modelo-autorizacion-miembros.md) | Modelo de autorización de miembros: un solo rol | aceptado | 2026-09-30 |
| [0003](./0003-host-cloudflare-pages.md) | Hosting: Cloudflare Pages (admin y sitios a medida) | aceptado | 2026-09-30 |
| [0004](./0004-login-admin-email-password.md) | Login del admin: email + password, sesión en localStorage | aceptado | 2026-09-30 |
| [0005](./0005-packages-core.md) | Paquete compartido `@pedidos/core` (fuente TypeScript) | aceptado | 2026-10-05 |
| [0006](./0006-identificacion-negocio-sitios.md) | Identificación del negocio en los sitios públicos | aceptado | 2026-10-06 |
| [0007](./0007-identidad-y-dominios-sitios-cliente.md) | Identidad y dominios de los sitios de cliente | aceptado | 2026-10-06 |
| [0008](./0008-cobro-acceso-panel.md) | Cobro del acceso al panel: servicio recurrente negociado | aceptado | 2026-10-08 |
| [0009](./0009-modelo-opciones-y-tags.md) | Modelo de menú: grupos de opciones y etiquetas | aceptado | 2026-10-08 |