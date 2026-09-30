// @ts-check
import { defineConfig, envField } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Tienda genérica multi-tenant — decisión: 1 build por negocio (PUBLIC_BUSINESS_SLUG, README §13/§19)
// Placeholder actual: aún no implementa el shell por tenant (README §25).
export default defineConfig({
  // site: 'https://<dominio-generico>',   // ← completar cuando exista dominio
  integrations: [sitemap()],
  env: {
    schema: {
      PUBLIC_BUSINESS_SLUG: envField.string({ context: 'client', access: 'public', optional: true }),
    },
  },
  vite: { envDir: '../../' },
});
