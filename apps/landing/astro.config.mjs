// @ts-check
import { defineConfig } from 'astro/config';

// Landing comercial pública — estática, sin datos ni variables de entorno
export default defineConfig({
  site: 'https://rapicarta.pages.dev',
  security: {
    csp: {
      directives: ["default-src 'self'"],
    },
  },
});
