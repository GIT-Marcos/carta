---
estado: aceptado
fecha: 2026-10-05
---

# Paquete compartido `@pedidos/core` (consumido como fuente TypeScript)

## Contexto

El admin definía los tipos del catálogo localmente (`apps/admin/src/lib/types.ts`). El storefront está por necesitar los mismos tipos, además del formato de precio es-AR, el generador del mensaje de WhatsApp, los helpers de días (convención `Date.getDay()`, README §10) y la URL pública de Supabase Storage. Tener esa lógica en dos apps genera duplicación y divergencia. La checklist de arquitectura establece que lo compartido entre ≥2 apps vive en `packages/*`.

## Decisión

Extraer `@pedidos/core` (workspace `packages/core`) con: tipos de entidades (`Business`, `Category`, `Product`, `Variant`, `Promotion`, `PromotionItem`, `VariantUnit`), `formatPrice` (es-AR sin decimales), `buildWhatsAppMessage`/`whatsappUrl`, `DAY_LABELS`/`daysSummary`/`isAvailableToday`, y `storagePublicUrl`.

Se consume como **fuente TypeScript directa**: el `exports` del package apunta a `src/index.ts` y cada app lo transpila con su bundler (Vite/Astro); no hay paso de build propio del package. El admin se refactoriza para consumirlo.

**No** se crea `packages/ui`: los estilos de cada app los consume hoy una sola app.

## Consecuencias

- Positivas:
  - Una única definición de tipos y de lógica de formato/mensaje/días/storage.
  - Sin build ni publicación del package; cambios inmediatos en ambas apps.
  - Detecta divergencias en `check` (los tipos son la frontera).
- Negativas / trade-offs:
  - Depende del bundler de cada app para transpilar TS de un workspace (Vite lo resuelve; si no, `optimizeDeps`/`resolve`).
  - Sin versionado ni aislamiento: un cambio en core afecta a todas las apps a la vez.

## Alternativas consideradas

- **Compilar `core` con `tsc` a `dist/`**: más pasos y configuración; innecesario en un monorepo con bundler.
- **Dejar los tipos en el admin y duplicarlos en el storefront**: divergencia garantizada entre apps.
- **Crear `packages/ui` ahora**: descartado por YAGNI; los estilos actuales los consume una sola app.
