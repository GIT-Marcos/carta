---
estado: aceptado
fecha: 2026-10-06
---

# Identidad y dominios de los sitios de negocio

## Contexto

Los sitios a medida (1 app/dominio por negocio, §17/§19/§20) reutilizan el backend compartido y el panel. Cada sitio ya identifica su negocio con un `businessSlug` horneado en el build (ADR 0006). Falta definir dónde vive la identidad completa del sitio (slug, dominio, tema) y cómo el deploy obtiene sus datos, sin un registro central que crezca con los negocios. Los negocios pueden tener dominio propio o no querer uno.

## Decisión

- **Un app por negocio**: `apps/site-<slug>` (workspace `@carta/site-<slug>`), creada **manualmente** tomando `demo-site` como referencia (sin scaffold automatizado); cada app conserva el **guard de build** del slug.
- **Identidad en la app**: `src/data/site.ts` con `{ businessSlug }` como única fuente por sitio.
- **Deploy por convención**: `admin` y `demo-site` siguen en `deploy.config.mjs`; los `apps/site-*` se **descubren** y su target se **deriva** (workspace del `package.json`, `dist`, proyecto `rapicarta-<slug>`, dominio desde `deploy.config.mjs`/convención con fallback `<proyecto>.pages.dev`).
- **Orquestación compartida**: el bootstrap del sitio vive en `packages/ui` (`bootstrapStorefront`); cada sitio aporta config + markup.
- **Dominios**: dominio propio del negocio **o** subdominio de plataforma; **provisional `<proyecto>.pages.dev`** hasta disponer de un dominio de plataforma. El dominio de deploy no vive en `site.ts`; `businesses.site_url` es la URL pública que alimenta el QR, no un dato de deploy.
- **Gate**: no se da de alta un sitio de negocio en producción hasta que la suite de RLS (E4) pase en verde.

> **Nota (2026-12-11):** la plataforma se renombró; la convención de esta decisión `carta-<slug>` hoy es `rapicarta-<slug>` (fuente: `scripts/deploy.mjs`). No cambia el fondo de la decisión.

## Consecuencias

- Positivas:
  - Sin registro central que crece; la identidad vive en cada sitio.
  - Sin duplicar la orquestación (`bootstrapStorefront` compartido).
  - El manifiesto de deploy solo contiene admin/demo.
  - Coherente con ADR 0006 (slug como constante de build) y con el modelo a medida.
- Negativas / trade-offs:
  - La coherencia entre sitios depende de la **convención documentada** (no hay scaffold que la imponga).
  - El discovery falla si no se respeta `apps/site-<slug>` / `src/data/site.ts`.
  - Cada sitio nuevo requiere trabajo manual (branding, contenido, config).

## Alternativas consideradas

- **Manifiesto central** (`deploy.config.mjs` con cada negocio): registro que crece y duplica la identidad.
- **Un repo por negocio**: duplica infra y dificulta compartir; descartado.
- **Scaffold automatizado**: descartado por decisión (sobreingeniería para el volumen esperado).
- **Storefront genérico (una app, slug en URL)**: ya descartado al adoptar sitios a medida.
- **Presets de tema reutilizables**: descartados por YAGNI; cada sitio es a medida.

## Criterios de revisita

- Si el volumen de negocios crece hasta justificar un scaffold o Workers for Platforms.
- Cuando exista un dominio de plataforma, revisar los subdominios de plataforma.