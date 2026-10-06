# Documentación del proyecto

Índice de toda la documentación. Regla: **un documento que no está en este mapa no existe**.

| Pregunta que responde | Documento | Público |
|---|---|---|
| ¿Qué decidimos y por qué? (estado actual) | `README.md` | Dev + agentes |
| ¿Cuál es la historia de una decisión? (contexto, alternativas, consecuencias) | `docs/adr/` | Dev + agentes |
| ¿Cómo toco el repo sin romperlo? (convenciones, comandos, estructura) | `AGENTS.md` | Dev + agentes |
| ¿Cómo opero y recupero? (backups, tenants, GC) | `ops/README.md` | Dev (operación) |
| ¿Cuál es el esquema de la base? (fuente de verdad) | `supabase/migrations/` (+ resumen en README §8) | Dev |
| ¿Cómo implemento una feature riesgosa? (specs descartables) | `docs/specs/` | Dev + agentes |

## Roles de cada documento

- **`README.md`** — visión general y **estado actual** de la arquitectura. No guarda historia ni alternativas muertas.
- **`docs/adr/`** — registro de **decisiones de arquitectura** (ADRs). Historia inmutable por decisión: contexto → decisión → consecuencias → alternativas.
- **`AGENTS.md`** — guía de colaboración para humanos y agentes: estructura, entorno, convenciones, comandos.
- **`ops/README.md`** — **runbook** operativo: procedimientos de operación y recuperación sobre Supabase remoto.
- **`supabase/migrations/`** — fuente de verdad del esquema; en etapa temprana se edita el archivo existente (`init`), **no** se crean migraciones nuevas.
- **`docs/specs/`** — design docs descartables para features riesgosas; se borran al implementar.

## Convenciones

- Un dato vive en **un solo lugar** y se referencia desde el resto (sin copias).
- Las decisiones nuevas o en revisión se registran como **ADR** (`docs/adr/README.md`).
- Los pendientes de definición viven en README §25 marcados `**POR DEFINIR**`; al decidirse, pasan a un ADR.