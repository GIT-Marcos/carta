---
estado: aceptado
fecha: 2026-10-06
---

# Identidad y dominios de los sitios de cliente

## Contexto

Los sitios a medida (1 app/dominio por cliente, §17/§19/§20) reutilizan el backend compartido y el panel admin. Cada sitio ya identifica su tenant con un `businessSlug` horneado en el build (ADR 0006). Falta definir dónde vive la identidad completa del sitio (slug, dominio, tema) y cómo el deploy obtiene sus datos, sin un registro central que crezca con los clientes. Los clientes pueden tener dominio propio o no querer uno.

## Decisión

- **Un app por cliente**: `apps/site-<slug>` (workspace `@pedidos/site-<slug>`), creada **manualmente** tomando `demo-site` como referencia (sin scaffold automatizado); cada app conserva el **guard de build** del slug.
- **Identidad en la app**: `src/data/site.ts` con `{ businessSlug, domain }` como única fuente por sitio.
- **Deploy por convención**: `admin` y `demo-site` siguen en `deploy.config.mjs`; los `apps/site-*` se **descubren** y su target se **deriva** (workspace del `package.json`, `dist`, proyecto `pedidos-<slug>`, dominio desde `site.ts` con fallback `<proyecto>.pages.dev`).
- **Orquestación compartida**: el bootstrap del sitio vive en `packages/ui` (`bootstrapStorefront`); cada sitio aporta config + markup.
- **Dominios**: dominio propio del cliente **o** subdominio de plataforma; **provisional `<proyecto>.pages.dev`** hasta disponer de un dominio de plataforma.
- **Gate**: no se da de alta un sitio de cliente en producción hasta que la suite de RLS (E4) pase en verde.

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

- **Manifiesto central** (`deploy.config.mjs` con cada cliente): registro que crece y duplica la identidad.
- **Un repo por cliente**: duplica infra y dificulta compartir; descartado.
- **Scaffold automatizado**: descartado por decisión (sobreingeniería para el volumen esperado).
- **Storefront genérico (una app, slug en URL)**: ya descartado al adoptar sitios a medida.
- **Presets de tema reutilizables**: descartados por YAGNI; cada sitio es a medida.

## Criterios de revisita

- Si el volumen de clientes crece hasta justificar un scaffold o Workers for Platforms.
- Cuando exista un dominio de plataforma, revisar los subdominios de plataforma.