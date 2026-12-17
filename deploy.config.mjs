// Manifiesto de deploy: build local + Direct Upload a Cloudflare Pages (ADR 0003).
// La versión de wrangler se fija para deploys reproducibles (npx wrangler@<ver>).
export const WRANGLER_VERSION = '4.148.0';
// Rama de producción de los proyectos Pages: el deploy pasa --branch para no caer en preview.
export const PRODUCTION_BRANCH = 'main';

export const targets = {
  admin: {
    workspace: '@carta/admin',
    dist: 'apps/admin/dist',
    project: 'rapicarta-admin',
    domain: 'rapicarta-admin.pages.dev',
  },
  'demo-site': {
    workspace: '@carta/demo-site',
    dist: 'apps/demo-site/dist',
    project: 'rapicarta-demo',
    domain: 'rapicarta-demo.pages.dev',
  },
  landing: {
    workspace: '@carta/landing',
    dist: 'apps/landing/dist',
    project: 'rapicarta',
    domain: 'rapicarta.pages.dev',
  },
};
