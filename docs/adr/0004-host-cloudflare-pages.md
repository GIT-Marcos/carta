---
estado: aceptado
fecha: 2026-09-30
---

# Hosting: Cloudflare Pages (storefront, admin y x-site)

## Contexto

Todos los sitios son **builds estáticos (SSG)** portables a cualquier static host (ADR 0001): el storefront con 1 build por negocio (`PUBLIC_BUSINESS_SLUG`), el admin central único y los sitios personalizados x-site (1 sitio a medida por cliente, §20). No hay API propia ni servidor; la operación la hace el desarrollador con scripts (§21). Los dominios son por negocio (pizzeriamaria.com). Se necesita un proveedor con plan gratuito, custom domains y deploy por CLI, sin descartar un futuro SSR (ADR 0001, "pospuesto, no descartado").

## Decisión

**Cloudflare Pages** es el proveedor de hosting de toda la plataforma:

- **Storefront**: 1 proyecto Pages por negocio, con su dominio propio y build con `PUBLIC_BUSINESS_SLUG`.
- **Admin**: 1 proyecto Pages para el panel central.
- **x-site**: mismo proveedor, **1 proyecto Pages por cliente**, cuando existan clientes reales (hoy `apps/x-site` es solo un placeholder de estructura).

El deploy se hace con **script local del operador vía wrangler** (no CI por ahora).

**No** se usa un host que exija servidor; si en el futuro el SEO por producto vuelve crítico el SSR (ADR 0001), se adopta el adapter de Astro para Cloudflare sin cambiar de proveedor.

## Consecuencias

- Positivas:
  - Plan gratis generoso: 500 builds/mes, ancho de banda ilimitado, custom domains gratis con SSL automático.
  - Un solo CLI y una sola operación para storefront, admin y x-site.
  - Camino a SSR on-demand (adapter de Astro) sin migrar de proveedor.
  - Las imágenes siguen saliendo de Supabase Storage (egress de Supabase, no del host): el bandwidth del host se mantiene liviano.
- Negativas / trade-offs:
  - Lock-in del pipeline de deploy (wrangler); mitigado porque los builds son estáticos portables.
  - Build minutes del free compartidos entre todos los tenants (500/mes); con pocos negocios sobra.
  - Dominios y DNS se gestionan en Cloudflare (acople razonable con Pages).

## Alternativas consideradas

- **Netlify**: descartado — free tier más acotado (100 GB de bandwidth, 300 min de build/mes) y sin camino tan claro a SSR con el mismo límite.
- **Vercel**: descartado por ahora — excelente con Astro, pero free tier con 100 GB de bandwidth y límites más ajustados para N proyectos.
- **GitHub Pages**: descartado — solo estático (sin camino a SSR) y modelo multi-proyecto por tenant incómodo.

## Criterios de revisita

- Si los builds o el bandwidth del free tier se acercan al límite con más negocios.
- Si SSR por producto se vuelve crítico (evaluar adapter de Cloudflare antes que cambiar de proveedor).
- Cuando haya clientes x-site reales, confirmar el flujo de 1 proyecto por cliente.