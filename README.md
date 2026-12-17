# carta

Plataforma web para negocios gastronómicos: publicar y administrar un catálogo. El cliente final consulta qué y a cuánto vende el negocio.

## Qué es y qué no es

- **Es:** un catálogo publicable y administrable, con carrito y CTA a WhatsApp; el panel genera el QR y el PDF del menú.
- **No es:** un sistema de pedidos ni de pagos. No almacena pedidos: el cierre ocurre por WhatsApp.

## Quién lo usa

- **Miembros:** personas del negocio, con Supabase Auth. Un usuario pertenece a un solo negocio y todos tienen los mismos permisos.
- **Clientes finales:** sin registro. Acceden al sitio público y cierran por WhatsApp.

## Stack

- Astro 7 (SSG) + TypeScript, Node ≥ 22.12.0
- Supabase (PostgreSQL, Auth, Storage, RLS)
- Cloudflare Pages (estático)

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

## Quick start

```bash
npm install
npm run dev:admin              # panel central (puerto 4321)
npm run dev:demo-site          # sitio de prueba
npm run dev:landing            # landing comercial
npm run build                  # build:admin + build:demo-site + build:landing
npm run check -w @carta/admin  # typecheck de un workspace (idem demo-site, landing, core, ui, ops)
npm run deploy -- admin        # build + Direct Upload a Cloudflare Pages
```

Las variables de entorno van en `.env` en la raíz; el detalle está en `AGENTS.md`.

## Documentación

- [docs/arquitectura.md](docs/arquitectura.md) — decisiones de arquitectura (detalle).
- [docs/adr/README.md](docs/adr/README.md) — registro de decisiones de arquitectura (ADRs).
- [ops/README.md](ops/README.md) — runbook operativo (negocios, backups, GC, límites, deploy).
- [AGENTS.md](AGENTS.md) — convenciones, entorno y proceso de trabajo (lector agente).
- [DESIGN.md](DESIGN.md) — identidad visual vigente.

## Licencia

MIT — ver [LICENSE](LICENSE).
