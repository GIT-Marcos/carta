#!/usr/bin/env node
// Guard de build compartido (ADR 0006).
// Se invoca desde el directorio de cada app (prebuild) y valida que
// src/data/site.ts tenga un businessSlug real, no un placeholder.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const PLACEHOLDERS = new Set(['', 'CHANGEME', '<slug>', 'TODO', 'TODO_SLUG']);

const target = process.argv[2] ?? 'src/data/site.ts';
const file = resolve(process.cwd(), target);

let source;
try {
  source = readFileSync(file, 'utf8');
} catch {
  console.error(`[check-site-slug] No se encontró ${file}`);
  process.exit(1);
}

const match = source.match(/businessSlug\s*:\s*(['"`])(.*?)\1/);
const slug = match ? match[2].trim() : '';

if (!slug || PLACEHOLDERS.has(slug)) {
  console.error(
    `[check-site-slug] businessSlug inválido ("${slug}") en ${file}.\n` +
      'Configurá el slug real del negocio antes de buildear (ADR 0006).',
  );
  process.exit(1);
}

console.log(`[check-site-slug] businessSlug = "${slug}"`);
