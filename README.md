# RapiCarta

![License: MIT](https://img.shields.io/badge/license-MIT-blue)
![Node](https://img.shields.io/badge/node-%E2%89%A522.12.0-339933?logo=nodedotjs&logoColor=white)
![Astro](https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white)
![Estado](https://img.shields.io/badge/status-en%20desarrollo-orange)

Plataforma web para negocios gastronómicos: publicar y administrar un catálogo. El cliente final consulta qué y a cuánto vende el negocio.

## Qué es y qué no es

- **Es:** un catálogo publicable y administrable, con carrito y CTA a WhatsApp; el panel genera el QR y el PDF del menú.
- **No es:** un sistema de pedidos ni de pagos. No almacena pedidos: el cierre ocurre por WhatsApp.

## Demos en vivo

- [Landing comercial](https://rapicarta.pages.dev)
- [Sitio de un negocio (demo)](https://rapicarta-demo.pages.dev)
- [Panel del negocio](https://rapicarta-admin.pages.dev) (login)

## Quién lo usa

- **Miembros:** personas del negocio, con Supabase Auth. Un usuario pertenece a un solo negocio y todos tienen los mismos permisos.
- **Clientes finales:** sin registro. Acceden al sitio público y cierran por WhatsApp.

## Cómo funciona

```
Cliente (web, sin registro)
  └─► sitio estático (Cloudflare Pages)
        └─► Supabase: lectura del catálogo con la publishable key + RLS
              └─► carrito ──► CTA WhatsApp (el pedido no se almacena)

Negocio
  └─► panel (login con Supabase Auth)
        └─► Supabase: escritura del catálogo; RLS aísla por business_id
```

Todo dato cuelga de `business_id`; RLS es la frontera de seguridad.

## Stack

- Astro 7 (SSG) + TypeScript, Node ≥ 22.12.0
- Supabase (PostgreSQL, Auth, Storage, RLS)
- Cloudflare Pages (estático)

## Quick start

Requisito: Node ≥ 22.12.0.

1. Dependencias y entorno:

```bash
npm install
cp .env.example .env    # completar PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run hooks:install
```

2. Datos: creá un proyecto en [Supabase](https://supabase.com/) y aplicá la migración inicial con la CLI (`supabase link` + `supabase db push`). Opcional, catálogo de prueba:

```bash
psql "<SESSION_POOLER_URL>" --single-transaction -v ON_ERROR_STOP=1 \
  -f supabase/seeds/negocio-demo.sql
```

3. Desarrollo:

```bash
npm run dev:admin              # panel central (puerto 4321)
npm run dev:demo-site          # sitio de prueba
npm run dev:landing            # landing comercial
npm run build                  # build:admin + build:demo-site + build:landing
npm run check -w @carta/admin  # typecheck de un workspace (idem demo-site, landing, core, ui, ops)
npm run deploy -- admin        # build + Direct Upload a Cloudflare Pages
npm run test:db                # pgTAP de RLS (requiere stack local con Docker)
```

## Estructura

```
apps/admin/        panel central del negocio
apps/demo-site/    sitio público de prueba
apps/landing/      landing comercial pública (rapicarta.pages.dev)
apps/site-<slug>/  sitios públicos de cada negocio
packages/core/     lógica y tipos compartidos
packages/ui/       estilos y bootstrap de storefront
ops/               CLI operativa del desarrollador
scripts/           guard de build, hook pre-commit y deploy
supabase/          migraciones y tests de RLS
```

## Estado

En desarrollo activo, operado por un desarrollador único con un negocio de prueba en producción. Escala objetivo: 4–12 negocios.

## Licencia

MIT — ver [LICENSE](LICENSE).
