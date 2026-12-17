// @ts-check
import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';

// Sitio de pruebas y demostración — negocio ficticio `negocio-demo`
const envDir = fileURLToPath(new URL('../../', import.meta.url));
const { PUBLIC_SUPABASE_URL } = loadEnv('production', envDir, 'PUBLIC_');
if (!PUBLIC_SUPABASE_URL) {
  throw new Error('PUBLIC_SUPABASE_URL no está en el .env raíz; security.csp lo requiere.');
}

// Deriva el origin limpio (sin path ni barra final). Fail-fast con mensaje claro:
// un valor malformado produciría un source inválido en el meta CSP.
let supabaseOrigin;
try {
  supabaseOrigin = new URL(PUBLIC_SUPABASE_URL).origin;
} catch {
  throw new Error(
    `PUBLIC_SUPABASE_URL en el .env raíz no es una URL válida (${PUBLIC_SUPABASE_URL}); security.csp la requiere con esquema (https://<ref>.supabase.co).`
  );
}

export default defineConfig({
  site: 'https://rapicarta-demo.pages.dev',
  security: {
    csp: {
      directives: [
        `default-src 'self'`,
        `img-src 'self' ${supabaseOrigin} data:`,
        `connect-src 'self' ${supabaseOrigin}`,
      ],
    },
  },
  vite: { envDir: '../../' },
});
