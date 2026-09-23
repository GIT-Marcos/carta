# AGENTS.md — pedidos (Astro + Supabase)

## Quick Start

```bash
# Install deps
npm install

# Dev server (background mode recommended)
astro dev --background

# Build for production
npm run build

# Preview production build
npm run preview
```

## Architecture Overview

**Stack:** Astro 7 + TypeScript + Supabase (PostgreSQL, Auth, RLS, Storage)

**Key constraints:**
- Multi-tenant: multiple businesses in one PostgreSQL DB, isolated via `business_id` + RLS
- No custom backend API — Supabase client used directly from Astro
- Cart is client-side only (localStorage/sessionStorage), not persisted
- Orders sent via WhatsApp — no payment gateway, no order storage
- Admin panel + public storefront in same Astro app

## Project Structure

```
src/
├── pages/           # Astro routes (storefront + admin)
├── layouts/         # Shared layouts
├── styles/          # Global CSS
└── ...              # Components, lib, utilities as needed
```

## Environment

Copy `.env.example` → `.env` and fill:
- `API_SUPABASE_URL` — Supabase project URL
- `MCP_SUPABASE_URL` — For opencode MCP integration (optional)

## Important Conventions

- **Security:** RLS is the security boundary. Frontend is NOT trusted.
- **Data isolation:** Every entity tied to `business_id`. Cross-tenant references prevented by DB constraints.
- **Soft deletes:** `deleted_at` timestamp cascade, not reversible.
- **Validation:** Frontend for UX only; all integrity enforced in DB.
- **Public IDs:** Businesses use readable `slug` for URLs; not a security mechanism.

## Development Notes

- Node ≥22.12.0 required
- `esbuild` allowScripts enabled
- No test/lint/typecheck scripts configured yet
- React/Svelte/Vue only if a specific UI justifies it

## Styling Strategy

**CSS nativo** con:
- **BEM** para nomenclatura de componentes (`.card__title`, `.btn--primary`)
- **Variables CSS** (`--color-primary`, `--space-4`) para theming multi-tenant
- **`@layer`** (`base`, `tokens`, `components`, `utilities`) para cascada predecible
- Sin Tailwind, sin CSS-in-JS, sin frameworks de utilidades

Estructura: `src/styles/{global.css, tokens.css, components/, utilities.css}`

## MCP Servers (opencode)

Configured in `.opencode/opencode.jsonc`:
- Context7 (library docs)
- Astro docs
- Supabase (requires `MCP_SUPABASE_URL` env)

## Reference

Full architecture decisions in `README.md` (400+ lines covering data model, auth, promotions, cart flow, etc.)