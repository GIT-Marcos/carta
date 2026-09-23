// @ts-check
import { defineConfig, envField } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Tienda genérica multi-tenant — un build para todos los negocios (ruta [slug])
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
