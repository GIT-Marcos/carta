// @ts-check
import { defineConfig } from 'astro/config';

// Sitio personalizado fijo del tenant "x-site" — dominio propio en el futuro
export default defineConfig({
  // site: 'https://<dominio-x-site>',     // ← completar cuando exista dominio
  vite: { envDir: '../../' },
});
