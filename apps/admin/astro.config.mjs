// @ts-check
import { defineConfig } from 'astro/config';

// Admin central único — RLS aísla tenants
export default defineConfig({
  vite: { envDir: '../../' },
});
