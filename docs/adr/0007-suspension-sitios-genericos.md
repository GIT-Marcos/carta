---
estado: aceptado
fecha: 2026-10-05
---

# Suspensión del producto de sitios genéricos (remoción en evaluación)

## Contexto

El modelo contempla dos productos: la tienda genérica (storefront multi-tenant, gratuita, operada por la plataforma) y los sitios a medida (x-site, servicio pago) (README §20). El storefront genérico está hoy implementado (shell por tenant con `PUBLIC_BUSINESS_SLUG`, catálogo en vivo, carrito y SEO; README §25) y es el que motiva buena parte de la maquinaria de plataforma: build por tenant (ADR 0001), theming por paletas en runtime (README §14) y la política de uso razonable del plan gratuito (README §20).

Su continuidad está en duda: no hay una decisión tomada sobre si mantener, congelar o eliminar por completo esa funcionalidad, y seguir invirtiendo en ella compite con el foco en el resto de los sitios.

## Decisión

Se **suspende toda producción de sitios genéricos**: no se generan, despliegan ni dan de alta nuevos storefronts genéricos, y se detiene la inversión en ese producto.

Queda **en evaluación** la eliminación completa de la funcionalidad de sitios genéricos (código, decisiones de arquitectura y modelo de negocio asociados). Este ADR no elimina código ni modifica ninguna decisión vigente.

## Consecuencias

- Positivas:
  - Se detiene la inversión en un producto cuya continuidad está en duda y se libera capacidad para definir el foco.
  - No hay cambios destructivos ni migraciones: la suspensión es reversible sin costo mientras no se decida la remoción.
  - El backend multi-tenant con RLS (ADR 0002), `ops` y el admin central no se ven afectados: son compartidos y siguen vigentes.
- Negativas / trade-offs:
  - Se deja de aprovechar (por ahora) el posible funnel de captación de una tienda gratuita.
  - El código y las decisiones del genérico quedan como deuda latente: si no se retoma ni se elimina, siguen costando (dependencias, seguridad, coherencia de docs).
  - Decisiones vigentes (ADR 0001, ADR 0004; README §13, §14, §20) quedan en estado intermedio: describen un producto hoy suspendido. Se mantienen sin cambios hasta que se resuelva la remoción, para no fabricar ADRs retroactivos ni reescribir decisiones que vuelven a ser la referencia si el producto se retoma.

## Alternativas consideradas

- **Mantener el genérico y seguir desarrollándolo**: descartado por ahora; no se justifica la inversión mientras su continuidad está en duda.
- **Eliminar directamente la funcionalidad del genérico**: descartado por ahora; la decisión no está tomada y la eliminación es costosa de revertir.
- **Congelar sin ADR (decisión informal)**: descartado; la suspensión afecta decisiones de arquitectura vigentes y debe quedar registrada para poder cuestionarse o revertirse con información.

## Criterios de revisita

Reevaluar cuando ocurra alguno de estos eventos:

- Se define si se elimina por completo la funcionalidad de sitios genéricos (ver README §25, `**POR DEFINIR**`). Si se decide eliminar, este ADR se reemplaza y se revisan ADR 0001 y ADR 0004 y README §13/§14/§20.
- Aparece demanda concreta de tiendas genéricas que justifique retomar el producto.
- Una dependencia de seguridad del código del genérico exige intervención (se evalúa mantener, aislar o eliminar).
