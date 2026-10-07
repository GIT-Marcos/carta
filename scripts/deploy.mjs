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

    let workspace = `@pedidos/${entry.name}`;
    const packageJsonPath = join(root, dir, 'package.json');
    if (existsSync(packageJsonPath)) {
      try {
        workspace = JSON.parse(readFileSync(packageJsonPath, 'utf8')).name ?? workspace;
      } catch {
        // si el package.json no se lee, se usa la convención
      }
    }

    const slug = entry.name.replace(/^site-/, '');
    const project = `pedidos-${slug}`;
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