// @ts-check
import { defineConfig } from 'astro/config';

// Sitio de pruebas y demostración — dominio propio en el futuro
export default defineConfig({
  // site: 'https://<dominio-demo-site>',  // ← completar cuando exista dominio
  vite: { envDir: '../../' },
});
