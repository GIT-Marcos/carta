---
estado: aceptado
fecha: 2026-10-06
---

# Identificación del negocio en los sitios públicos

## Contexto

El backend es una única base PostgreSQL multi-tenant (ADR 0001): el catálogo de todos los negocios vive en las mismas tablas. Los sitios públicos son builds estáticos independientes, 1 app y 1 dominio por negocio (§13, §17, §19), y consultan el catálogo en runtime desde el navegador con la key publishable (§13).

La RLS anon expone solo lo activo, pero **no filtra por negocio**: una consulta sin scope devolvería el catálogo activo de todos los negocios mezclado. Por lo tanto cada sitio debe indicar de qué negocio son los datos que lee.

El `slug` de `businesses` ya es el identificador público legible y único (§17) y no se renombra. No hay SSR (hosting estático, ADR 0003); la policy `businesses public read` permite a anon resolver un negocio por su slug.

## Decisión

Cada sitio público carga su negocio como una **constante de build**: `businessSlug` en `apps/<sitio>/src/data/site.ts`. El build la hornea como literal; no hay parámetro en el deploy.

En runtime, el navegador resuelve `business_id` consultando `businesses?slug=eq.<slug>` (policy `businesses public read`) y **scopea todas las consultas del catálogo** con `.eq('business_id', …)`.

Los sitios a medida se crean **manualmente tomando `demo-site` como referencia** (ADR 0007) y cada app incluye un **guard de build** que falla si el `businessSlug` es un placeholder.

Convenciones de nombres asociadas (infraestructura):

- Proyecto Cloudflare Pages del admin: `rapicarta-admin`.
- Proyecto Cloudflare Pages del demo: `rapicarta-demo`; dominio gratuito `rapicarta-demo.pages.dev`.

> **Nota (2026-12-11):** la plataforma se renombró; los proyectos/dominios originales (`carta-admin`, `carta-demo`) hoy son `rapicarta-admin` y `rapicarta-demo` (fuente: `deploy.config.mjs`). No cambia el fondo de la decisión.

**No** se crea una tabla `business_domains` ni se resuelve el tenant por dominio mientras el hosting sea SSG; se evaluará si se adopta SSR.

## Consecuencias

- Positivas:
  - No requiere cambios de esquema: `businesses.slug` ya existe y es único.
  - Determinista y sin parámetros de deploy: el slug queda dentro del artefacto.
  - Alineado con el `slug` como identificador público (admin, ops, §17).
  - Independiente del dominio: un sitio puede cambiar de dominio sin tocar datos.
  - Deja abierto el camino a SSR (el slug sirve como clave de unión si se añade una tabla de dominios).
- Negativas / trade-offs:
  - Riesgo de arrastrar el slug equivocado al copiar la plantilla; mitigado por la convención documentada (ADR 0007) y el guard de build.
  - La policy `businesses public read` (`using (true)`) permite a anon enumerar todos los negocios (nombre, slug, whatsapp, instagram, logo). Se acepta como dato de contacto público del negocio.

## Alternativas consideradas

- **Dominio → negocio (tabla `business_domains`)**: coincide con "el dominio identifica al negocio", pero exige tabla nueva (migración), lookup en runtime y sincronía deploy↔DB; se pospone hasta un eventual SSR.
- **Slug en la URL (`/slug`, `?business=`)**: modelo de storefront genérico (una app para todos); ya descartado y eliminado al adoptar sitios a medida.
- **Un proyecto Supabase por negocio**: descartado en ADR 0001 por costo de operación y multiplicación de límites.
- **`business_id` horneado**: alternativa menor; se prefiere el slug por ser el identificador público legible y estable.

## Criterios de revisita

- Si se adopta SSR (evaluar la tabla de dominios y la resolución por `Host`).
- Si un negocio requiere más de un dominio.
- Si la enumeración anon de `businesses` se vuelve un problema de privacidad (endurecer la policy o exponer solo campos mínimos).
