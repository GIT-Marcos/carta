---
estado: aceptado
fecha: 2026-10-08
---

# Modelo de menú: grupos de opciones y etiquetas

## Contexto

El catálogo se diseñó con forma de e-commerce: `productos → presentaciones` con el precio en la presentación, sin capa de personalización. Para una **carta** eso deja afuera lo que distingue a un menú: **personalizar el plato** (extras, quitar ingredientes, punto de cocción, elección obligatoria, "viene con") y **metadatos** (dietarios/alérgenos). El estándar de la industria (Toast, Square, Wix, Flipdish, Maple) resuelve esto con **grupos de modificadores/opciones** junto al ítem, donde el precio vive en la presentación y la personalización en grupos con reglas. Se busca soportar **todo tipo de negocio gastronómico** (no solo comida rápida) con un modelo **simple, barato y confiable** (plan gratuito, sin frameworks UI).

## Decisión

- Agregar **grupos de opciones por producto** (`option_groups`): `min_select` (0 = opcional, ≥1 = obligatorio) y `max_select` (`null` = sin límite).
- Agregar **opciones** (`options`): `price_delta` (0, positivo o **negativo**), `is_default` ("viene con") y `sort_order`.
- **Quitar ingredientes** se modela como una opción con `price_delta = 0` (p. ej. grupo "Sin ingredientes").
- Agregar **etiquetas predefinidas** en `products`: `dietary_tags` y `allergens` (`text[]` con `check` contra listas fijas).
- **Se mantiene `producto → presentación`**: la presentación es la **forma vendible con precio** (tamaño/porción/peso) y la opción es **personalización al vender**. Es el patrón estándar (ítem → presentación + modificadores).
- **Fuera de alcance** (YAGNI hasta que un negocio lo pida): grupos **reutilizables** entre platos, grupos **anidados**, **precios por secuencia/tamaño** (pizzas), sustitución con crédito, por local, y **filtro** por tag en el sitio (solo se muestran las etiquetas).

Se descarta el término de industria *variant*: el lenguaje del negocio y la UI usan «presentación»; queda solo como referencia.
- **No se agrega** una presentación "única" automática: el negocio carga la presentación a mano (coherente con "todo ítem tiene ≥1 presentación").
- El corte/estado se rige por lo ya existente: los grupos/opciones solo tienen `is_active` (no `is_available`) y las escrituras pasan por RLS (membresía + `panel_access_enabled`, docs/arquitectura.md §6).

## Consecuencias

- Positivas:
  - La carta captura la personalización real de cualquier rubro con **una sola abstracción** (`min/max` + `price_delta` + `is_default` + opción a precio 0).
  - Coherente con el patrón de la industria (presentaciones = precio; opciones = personalización) y con el modelo multi-tenant/RLS (§5, §8).
  - Sin paquetes nuevos: DOM propio y CSS nativo.
- Negativas / trade-offs:
  - Cada grupo pertenece a un producto: si muchos platos comparten un grupo (p. ej. "Leche"), se **duplica** la carga (no hay biblioteca reutilizable).
  - La lista de tags vive **en dos lugares** (`packages/core/src/tags.ts` y el `check` de la migración): al cambiarla, se tocan ambos.
  - `min/max` se **valida en el cliente** (el carrito descarta líneas; la RLS no lo verifica).
  - Las **promociones** no soportan opciones (sin cambios en `save_promotion`).
  - El precio de la línea es `presentación + Σ deltas` (con tope en 0); no hay precios por secuencia.

## Alternativas consideradas

- **Modelo completo tipo Toast** (grupos reutilizables + anidado + precios por secuencia/tamaño): descartado por complejidad (esquema, UI y carrito) frente al volumen actual.
- **Modificadores en JSONB** en `products`/`presentations`: descartado por mala consultabilidad y por romper el patrón relacional/RLS del proyecto.
- **Ingredientes removibles** como entidad aparte (con flag): descartado; "sin X" se cubre con opciones a precio 0.
- **Precio en el producto** (tamaños como opciones): descartado; contradice el patrón ítem→presentación y afectaría `promotion_items`.
