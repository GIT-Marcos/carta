#!/usr/bin/env node
// Deploy local: build del workspace + Direct Upload a Cloudflare Pages (ADR 0003).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PRODUCTION_BRANCH, targets, WRANGLER_VERSION } from '../deploy.config.mjs';

const root = resolve(process.cwd());
const name = process.argv[2];

if (!name) {
  console.error('Uso: npm run deploy -- <target>');
  console.error(`Targets: ${Object.keys(targets).join(', ')}`);
  process.exit(1);
}

const target = targets[name];
if (!target) {
  console.error(`Target desconocido: "${name}". Disponibles: ${Object.keys(targets).join(', ')}`);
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
