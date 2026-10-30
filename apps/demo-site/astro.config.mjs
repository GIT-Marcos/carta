// @ts-check
import { defineConfig } from 'astro/config';

// Sitio de pruebas y demostración — negocio ficticio `negocio-demo`
export default defineConfig({
  site: 'https://pedidos-demo.pages.dev',
  vite: { envDir: '../../' },
});
