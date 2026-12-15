---
estado: aceptado
fecha: 2026-09-30
---

# Multi-tenant en una única base de datos con RLS

## Contexto

La plataforma sirve a N negocios con un solo backend compartido y un panel central único. Se necesita aislar los datos de cada negocio de forma robusta: los datos de distintos negocios nunca deben mezclarse, y el aislamiento **no puede depender del frontend**, que no es una frontera de seguridad. Los recursos de infraestructura son mínimos (plan gratuito).

## Decisión

Se usa **una única base de datos PostgreSQL** para todos los negocios, en lugar de un proyecto Supabase por negocio. Cada negocio es una entidad (`businesses`) dentro de la misma base; toda entidad del catálogo lleva `business_id`.

**Row Level Security (RLS) es la frontera de seguridad**: el frontend no es confiable. Se combina `unique(id, business_id)` con **foreign keys compuestas** (`products→categories`, `presentations→products`, `promotion_items→promotions`/`presentations`) para impedir referencias cruzadas entre tenants a nivel de esquema.

**No** hay borrado lógico (soft-delete): el borrado es físico, definitivo e irreversible; la visibilidad se controla con `is_active`/`is_available`.

## Consecuencias

- Positivas:
  - Un solo backend, un solo esquema, un solo panel: operación simple y barata.
  - El aislamiento está garantizado por el motor de datos, no por el cliente.
  - Multi-membresía futura (un usuario en varios negocios) queda abierta en el diseño.
- Negativas / trade-offs:
  - **RLS es un punto crítico**: cada policy es un punto de falla de aislamiento; exige revisión y testing (docs/arquitectura.md §6).
  - Los límites del plan gratuito (almacenamiento, egress) son **globales y compartidos** por todos los negocios (§20).
  - Sin backups automáticos ni PITR en plan gratuito; el respaldo es responsabilidad del operador (§22).

## Alternativas consideradas

- **Un proyecto Supabase por negocio**: descartado por costo de operación (N proyectos, N schemas, N configuraciones), complejidad de un panel central y multiplicación de límites a gestionar.
- **Soft-deletes**: descartado; la visibilidad se controla con estados activo/disponible y el borrado físico evita el ruido y la complejidad del borrado lógico.