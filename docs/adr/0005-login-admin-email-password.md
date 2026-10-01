---
estado: aceptado
fecha: 2026-09-30
---

# Login del admin: email + password, sesión en localStorage

## Contexto

El admin es una app estática (SSG, sin servidor ni SSR): no hay middleware ni cookies HttpOnly disponibles. Los usuarios son miembros de negocios (1-3 por negocio, §7, ADR 0003). La gestión de cuentas se hace vía ops (invitación con password, `reset-password`). Hoy el frontend (`admin-app.ts`) redirige a `/login`, página que aún no existe. La autenticación usa Supabase Auth y la RLS filtra por `auth.uid()` vía `business_memberships`.

## Decisión

El inicio de sesión del admin es **email + password** vía Supabase Auth, con sesión persistida en **localStorage** (comportamiento por defecto de supabase-js y la única opción en hosting estático sin servidor).

Se implementan tres páginas/flujos:

- `/login` — formulario email + password (`signInWithPassword`).
- Logout — `supabase.auth.signOut()`.
- Recuperación — `resetPasswordForEmail` (el `ops reset-password` ya cubre el lado operador).

El guard de rutas es client-side con `onAuthStateChange` (patrón ya presente en `admin-app.ts`).

**No** se usa magic link (se pospone), **no** cookies HttpOnly (requieren SSR), **no** MFA ni captcha por ahora.

## Consecuencias

- Positivas:
  - Simple y ya soportado por ops (invitación con password y reset).
  - Sin servidor ni infraestructura extra; RLS sigue siendo la frontera de seguridad real (§6).
  - Coherente con la elección de Cloudflare Pages (ADR 0004), hosting estático.
- Negativas / trade-offs:
  - El token de sesión vive en localStorage → un XSS podría leerlo. Aceptado: herramienta interna, pocos usuarios, RLS protege los datos.
  - Los usuarios deben recordar una contraseña (magic link queda como mejora futura de UX si lo pide el negocio).
  - Sin captcha, se depende de los rate limits de Supabase Auth en plan gratuito.

## Alternativas consideradas

- **Magic link**: mejor UX, pero requiere emails operativos y no se justifica hoy; pospuesto.
- **Cookies HttpOnly con `@supabase/ssr`**: descartado — requiere SSR/middleware, no disponible en hosting estático (ADR 0004).
- **MFA**: descartado por YAGNI (1-3 usuarios de confianza, ADR 0003).

## Criterios de revisita

- Si aparece spam de intentos de login (habilitar captcha de Supabase).
- Si el usuario final reclama la UX de magic link.
- Si el admin migrara a SSR en el futuro, evaluar cookies HttpOnly.