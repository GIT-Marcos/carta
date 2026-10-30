---
estado: aceptado
fecha: 2026-09-30
---

# Hosting: Cloudflare Pages (admin y sitios a medida)

## Contexto

Los sitios son **builds estáticos (SSG)** portables a cualquier static host: el admin central único y los sitios personalizados (1 sitio a medida por negocio, §20). No hay API propia ni servidor; la operación la hace el desarrollador con scripts (§21). Los dominios son por sitio (pizzeriamaria.com). Se necesita un proveedor con plan gratuito, custom domains y deploy por CLI, sin descartar un futuro SSR ("pospuesto, no descartado").

## Decisión

**Cloudflare Pages** es el proveedor de hosting de toda la plataforma:

- **Admin**: 1 proyecto Pages para el panel central.
- **Sitios a medida**: mismo proveedor, **1 proyecto Pages por negocio**, cuando existan negocios reales (hoy `apps/demo-site` es un sitio de pruebas/demostración).

El deploy se hace con **script local del operador vía wrangler** (no CI por ahora).

**No** se usa un host que exija servidor; si en el futuro el SSR se vuelve crítico, se adopta el adapter de Astro para Cloudflare sin cambiar de proveedor.

## Consecuencias

- Positivas:
  - Plan gratis generoso: 500 builds/mes, ancho de banda ilimitado, custom domains gratis con SSL automático.
  - Un solo CLI y una sola operación para admin y sitios.
  - Camino a SSR on-demand (adapter de Astro) sin migrar de proveedor.
  - Las imágenes siguen saliendo de Supabase Storage (egress de Supabase, no del host): el bandwidth del host se mantiene liviano.
- Negativas / trade-offs:
  - Lock-in del pipeline de deploy (wrangler); mitigado porque los builds son estáticos portables.
  - Build minutes del free compartidos entre todos los sitios (500/mes); con pocos sitios sobra.
  - Dominios y DNS se gestionan en Cloudflare (acople razonable con Pages).

## Alternativas consideradas

- **Netlify**: descartado — free tier más acotado (100 GB de bandwidth, 300 min de build/mes) y sin camino tan claro a SSR con el mismo límite.
- **Vercel**: descartado por ahora — excelente con Astro, pero free tier con 100 GB de bandwidth y límites más ajustados para N proyectos.
- **GitHub Pages**: descartado — solo estático (sin camino a SSR) y modelo multi-proyecto incómodo.

## Criterios de revisita

- Si los builds o el bandwidth del free tier se acercan al límite con más sitios.
- Si SSR se vuelve crítico (evaluar adapter de Cloudflare antes que cambiar de proveedor).
- Cuando haya negocios a medida reales, confirmar el flujo de 1 proyecto por negocio.
