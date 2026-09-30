---
estado: aceptado
fecha: 2026-09-30
---

# Renderizado de la tienda: SSG shell + catálogo en vivo, 1 build por negocio

## Contexto

Cada negocio tiene una tienda pública independiente, identificada por su propio dominio (§17). La plataforma no tiene API propia; los clientes se sirven de la API de Supabase. Se necesita que los cambios del negocio en el panel se reflejen al instante, sin rebuild ni intervención del desarrollador. Los recursos de hosting e infraestructura son mínimos (plan gratuito de Supabase).

## Decisión

Cada tienda se genera como **sitio estático (SSG)** cuyo build produce únicamente el **shell**: estructura HTML/CSS, theming y branding (§14), metadata y SEO base, e identidad del tenant (`business_id`). El **catálogo no se congela en el build**: se consulta en **runtime desde el navegador** contra Supabase con la key publishable, filtrando por `business_id`.

**No** se usa un único build multi-tenant con ruta `[slug]` (contradice la identidad por dominio propio de cada negocio).

Se usa **1 build por negocio** con `PUBLIC_BUSINESS_SLUG` (`npm run build:store` por tenant), desplegado a su dominio. Implementación pendiente (§25).

## Consecuencias

- Positivas:
  - Los cambios del catálogo en el panel se reflejan **al instante**, sin rebuild ni pipeline.
  - El build es portable a cualquier static host (sin servidor).
  - Un solo ambiente de producción; el desarrollo corre local contra Supabase remoto.
- Negativas / trade-offs:
  - **SEO de productos individuales limitado**: el catálogo se renderiza con JavaScript y no queda indexado como HTML estático; solo el shell y la metadata son indexables. Aceptable en la etapa actual (negocios locales, tráfico por mapa y redes).
  - N tiendas = N builds/pipelines que operar.
  - La visibilidad depende de la RLS anon (solo expone lo activo) y la disponibilidad (`is_available`) la interpreta el cliente.

## Alternativas consideradas

- **Rebuild-on-webhook** (Database Webhooks de Supabase → build hook del hosting): descartado por latencia (cola de webhooks + build + deploy), complejidad multi-tenant (N tiendas = N pipelines) y consumo de recursos del hosting en plan gratuito.
- **SSR/ISR**: pospuesto, no descartado. Si el SEO por producto se vuelve crítico, la evolución prevista es SSR on-demand con caché (Astro 7), reutilizando la misma capa de datos. No es la decisión actual.
- **Un solo build multi-tenant con ruta `[slug]`**: descartado; cada negocio vive en su propio dominio, no en un path.