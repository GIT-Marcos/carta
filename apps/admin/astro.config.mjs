// @ts-check
import { defineConfig } from 'astro/config';

// Admin central único — RLS aísla tenants
export default defineConfig({
  site: 'https://rapicarta-admin.pages.dev',
  vite: { envDir: '../../' },
});
