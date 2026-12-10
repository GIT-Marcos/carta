#!/usr/bin/env node
// Deploy local: build del workspace + Direct Upload a Cloudflare Pages (ADR 0003).
// Targets explícitos (admin/demo) en deploy.config.mjs; los sitios de cliente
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
    const project = `carta-${slug}`;
    let domain = `${project}.pages.dev`;

    const siteTsPath = join(root, dir, 'src', 'data', 'site.ts');
    if (existsSync(siteTsPath)) {
      try {
        const source = readFileSync(siteTsPath, 'utf8');
        const match = source.match(/domain\s*:\s*(['"`])(.*?)\1/);
        if (match?.[2]?.trim()) domain = match[2].trim();
      } catch {
        // sin site.ts se usa el fallback
      }
    }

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

// Preflight de entorno (global para todos los targets): aborta antes del
// build si no hay credenciales públicas de Supabase. Parser mínimo de .env
// (KEY=VALUE, ignora comentarios `#` y líneas vacías), sin dependencias.
function preflightEnv() {
  const env = { ...process.env };
  const envPath = join(root, '.env');
  if (existsSync(envPath)) {
    for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      const quote = value[0];
      if ((quote === '"' || quote === "'") && value.length >= 2 && value.endsWith(quote)) {
        value = value.slice(1, -1);
      }
      if (!Object.hasOwn(env, key)) env[key] = value; // .env completa; no pisa process.env
    }
  }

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

warnDirtyTree();
preflightEnv();

// 1) Build (en los sitios corre el guard de slug vía prebuild)
run('npm', ['run', 'build', '-w', target.workspace]);

const dist = resolve(root, target.dist);
if (!existsSync(dist)) {
  console.error(`No se encontró el build en ${dist}`);
  process.exit(1);
}

// 2) Deploy (Direct Upload)
run('npx', ['--yes', `wrangler@${WRANGLER_VERSION}`, 'pages', 'deploy', target.dist, '--project-name', target.project, '--branch', PRODUCTION_BRANCH]);

console.log(`\nListo: https://${target.domain}`);