// @ts-check
import { defineConfig, envField } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Tienda genérica multi-tenant — 1 build por negocio (PUBLIC_BUSINESS_SLUG, README §13/§19)
export default defineConfig({
  site: 'https://pedidos-app',
  integrations: [sitemap()],
  env: {
    schema: {
      PUBLIC_BUSINESS_SLUG: envField.string({ context: 'client', access: 'public', optional: true }),
      PUBLIC_SUPABASE_URL: envField.string({ context: 'client', access: 'public', optional: true }),
      PUBLIC_SUPABASE_PUBLISHABLE_KEY: envField.string({
        context: 'client',
        access: 'public',
        optional: true,
      }),
    },
  },
  vite: { envDir: '../../' },
});
