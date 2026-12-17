#!/usr/bin/env node
// Deploy local: build del workspace + Direct Upload a Cloudflare Pages (ADR 0003).
// Targets explícitos (admin/demo-site/landing) en deploy.config.mjs; los sitios de cliente
// (apps/site-*) se descubren por convención (ADR 0007).
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PRODUCTION_BRANCH, targets, WRANGLER_VERSION } from '../deploy.config.mjs';

const root = resolve(process.cwd());
const name = process.argv[2];

function discoverSiteTargets() {
  const appsDir = join(root, 'apps');
  if (!existsSync(appsDir)) return {};
  const discovered = {};
  for (const entry of readdirSync(appsDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith('site-')) continue;
    const dir = `apps/${entry.name}`;

    let workspace = `@carta/${entry.name}`;
    const packageJsonPath = join(root, dir, 'package.json');
    if (existsSync(packageJsonPath)) {
      try {
        workspace = JSON.parse(readFileSync(packageJsonPath, 'utf8')).name ?? workspace;
      } catch {
        // si el package.json no se lee, se usa la convención
      }
    }

    const slug = entry.name.replace(/^site-/, '');
    const project = `rapicarta-${slug}`;
    // Dominio siempre por convención (ADR 0007): site.ts solo declara businessSlug.
    const domain = `${project}.pages.dev`;
    discovered[entry.name] = { workspace, dist: `${dir}/dist`, project, domain };
  }
  return discovered;
}

const allTargets = { ...targets, ...discoverSiteTargets() };

if (!name) {
  console.error('Uso: npm run deploy -- <target>');
  console.error(`Targets: ${Object.keys(allTargets).join(', ')}`);
  process.exit(1);
}

const target = allTargets[name];
if (!target) {
  console.error(`Target desconocido: "${name}". Disponibles: ${Object.keys(allTargets).join(', ')}`);
  process.exit(1);
}

function run(cmd, args) {
  console.log(`\n$ ${[cmd, ...args].join(' ')}`);
  const result = spawnSync(cmd, args, { stdio: 'inherit', cwd: root, shell: true });
  if (result.status !== 0) {
    console.error(`Falló: ${[cmd, ...args].join(' ')}`);
    process.exit(result.status ?? 1);
  }
}

// Parser mínimo de .env (KEY=VALUE, ignora comentarios `#` y líneas vacías).
// Devuelve process.env + claves del .env que no existan allí (.env completa;
// no pisa process.env). Sin dependencias. Lo consumen preflightEnv() y
// preflightSlug().
function loadEnv() {
  const env = { ...process.env };
  const envPath = join(root, '.env');
  if (existsSync(envPath)) {
    for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      // Prefijo `export ` (shell): se descarta. `export` pegado a la clave y
      // valores multilínea quedan fuera → abort explícito del preflight. Con
      // el strip, formas distintas de una misma clave colisionan en ella y
      // gana la primera aparición en el archivo.
      const rawKey = line.slice(0, eq).trim();
      const key = rawKey.startsWith('export ') ? rawKey.slice('export '.length).trim() : rawKey;
      let value = line.slice(eq + 1).trim();
      const quote = value[0];
      if ((quote === '"' || quote === "'") && value.length >= 2 && value.endsWith(quote)) {
        value = value.slice(1, -1);
      }
      if (!Object.hasOwn(env, key)) env[key] = value;
    }
  }
  return env;
}

// Preflight de entorno (global para todos los targets): aborta antes del
// build si no hay credenciales públicas de Supabase.
function preflightEnv() {
  const env = loadEnv();

  const problems = [];
  const url = env.PUBLIC_SUPABASE_URL ?? '';
  const apiKey = env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
  if (!url) problems.push('PUBLIC_SUPABASE_URL no está definida (falta en el .env raíz y en el entorno).');
  else if (!url.startsWith('https://')) problems.push(`PUBLIC_SUPABASE_URL debe empezar con "https://" (valor actual: "${url}").`);
  if (!apiKey) problems.push('PUBLIC_SUPABASE_PUBLISHABLE_KEY no está definida (falta en el .env raíz y en el entorno).');
  if (problems.length > 0) {
    console.error('[deploy] Preflight de entorno: abortando antes del build.');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
}

// Advertencia no bloqueante: el deploy buildea el working tree; si hay
// cambios sin commitear, lo publicado puede no corresponder a ningún commit.
function warnDirtyTree() {
  const status = spawnSync('git', ['status', '--porcelain'], { cwd: root, shell: true, encoding: 'utf8' });
  if (status.error || status.status !== 0) return; // sin repo o git falló: omitir sin abortar
  if (status.stdout && status.stdout.trim()) {
    console.warn(
      '[deploy] Advertencia: hay cambios sin commitear (working tree sucio); lo publicado puede no corresponder a ningún commit. Convención: commitear antes de deployar (ops/README.md §10).',
    );
  }
}

// Preflight de slug (solo targets de sitio): verifica que el negocio exista
// en la DB vía REST anónimo (RLS `businesses public read`). Formato y
// placeholders siguen a cargo de check-site-slug.mjs en prebuild; aquí solo
// existencia: un slug inexistente publica un sitio vacío en silencio y contra
// una DB inalcanzable se deployaría a ciegas. Regex duplicado del guard a
// propósito (brief §8.1: tooling raíz; extraerlo a core metería tooling en apps).
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
let siteUrl = null; // businesses.site_url si la fila la trae; lo usa el mensaje final

async function preflightSlug(target) {
  const siteTsPath = join(root, target.dist.replace(/\/dist$/, ''), 'src', 'data', 'site.ts');
  if (!existsSync(siteTsPath)) return; // admin no tiene site.ts: salta el chequeo
  let slug = '';
  try {
    const match = readFileSync(siteTsPath, 'utf8').match(/businessSlug\s*:\s*(['"`])(.*?)\1/);
    slug = match?.[2]?.trim() ?? '';
  } catch {
    return; // sin lectura de site.ts: el guard de prebuild abortará si corresponde
  }
  if (!slug || !SLUG_RE.test(slug)) return; // formato: responsabilidad del guard

  const env = loadEnv();
  let rows;
  try {
    const response = await fetch(
      `${env.PUBLIC_SUPABASE_URL}/rest/v1/businesses?slug=eq.${encodeURIComponent(slug)}&select=slug,site_url`,
      {
        headers: {
          apikey: env.PUBLIC_SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${env.PUBLIC_SUPABASE_PUBLISHABLE_KEY}`,
        },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok) {
      const body = (await response.text()).trim().slice(0, 200); // ej.: PostgREST "permission denied..."
      console.error(`[deploy] No se pudo verificar el slug "${slug}" contra la DB (HTTP ${response.status})${body ? `: ${body}` : ''}.`);
      process.exit(1);
    }
    rows = await response.json();
  } catch (error) {
    console.error(`[deploy] No se pudo verificar el slug "${slug}" contra la DB: ${error?.cause?.code ?? error?.message ?? error}`);
    process.exit(1);
  }
  if (!Array.isArray(rows)) {
    // 200 con cuerpo válido que no es el array esperado (intermediario misbehaving).
    console.error(`[deploy] No se pudo verificar el slug "${slug}" contra la DB (respuesta inesperada de la API REST).`);
    process.exit(1);
  }
  if (rows.length === 0) {
    console.error(
      `[deploy] El slug "${slug}" no existe en businesses. Provisioná el negocio con ops antes de deployar (ops/README.md §3).`,
    );
    process.exit(1);
  }
  if (rows[0].site_url) siteUrl = rows[0].site_url;
  console.log(`[deploy] Slug "${slug}" verificado en la DB.`);
}

warnDirtyTree();
preflightEnv();

// Preflight de slug (solo sitios): el negocio debe existir en la DB.
await preflightSlug(target);

// 1) Build (en los sitios corre el guard de slug vía prebuild)
run('npm', ['run', 'build', '-w', target.workspace]);

const dist = resolve(root, target.dist);
if (!existsSync(dist)) {
  console.error(`No se encontró el build en ${dist}`);
  process.exit(1);
}

// 2) Deploy (Direct Upload)
run('npx', ['--yes', `wrangler@${WRANGLER_VERSION}`, 'pages', 'deploy', target.dist, '--project-name', target.project, '--branch', PRODUCTION_BRANCH]);

// URL final: la canónica businesses.site_url si el preflight la trajo
// (la columna guarda la URL completa, con esquema: check constraint ^https://);
// si no, el dominio del target con su esquema (config para admin/demo-site,
// convención `rapicarta-<slug>.pages.dev` para sitios descubiertos).
console.log(`\nListo: ${siteUrl ?? `https://${target.domain}`}`);