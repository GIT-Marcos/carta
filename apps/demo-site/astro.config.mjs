// @ts-check
import { defineConfig } from 'astro/config';

// Sitio de pruebas y demostración — negocio ficticio `negocio-demo`
export default defineConfig({
  site: 'https://rapicarta-demo.pages.dev',
  vite: { envDir: '../../' },
});
