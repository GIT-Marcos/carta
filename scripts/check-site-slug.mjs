#!/usr/bin/env node
// Guard de build compartido (ADR 0006).
// Se invoca desde el directorio de cada app (prebuild) y valida que
// src/data/site.ts tenga un businessSlug real, no un placeholder.
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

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

// Formato: minúsculas, dígitos y guiones internos. Longitud ≤ 40: cota
// conservadora para el proyecto Pages `rapicarta-<slug>` (no el límite exacto).
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 40;

if (!SLUG_RE.test(slug)) {
  console.error(
    `[check-site-slug] businessSlug "${slug}" no cumple el formato permitido en ${file}.\n` +
      'Solo minúsculas a-z, dígitos 0-9 y guiones internos; sin mayúsculas, acentos, espacios ni guiones en los extremos.',
  );
  process.exit(1);
}

if (slug.length > MAX_SLUG_LENGTH) {
  console.error(
    `[check-site-slug] businessSlug "${slug}" supera ${MAX_SLUG_LENGTH} caracteres en ${file}.\n` +
      'La cota existe para que el proyecto Pages "rapicarta-<slug>" sea válido.',
  );
  process.exit(1);
}

// Cross-check con el directorio: si la app es `site-<x>`, el slug debe ser `<x>`.
// `demo-site` no empieza con "site-", así que queda cubierto solo por el charset.
const dirBase = basename(process.cwd());
if (dirBase.startsWith('site-')) {
  const dirSlug = dirBase.slice('site-'.length);
  if (slug !== dirSlug) {
    console.error(
      `[check-site-slug] businessSlug "${slug}" no coincide con el directorio "${dirBase}" (se esperaba "${dirSlug}").\n` +
        `Revisá ${file}: probablemente se copió de otro sitio (ADR 0007).`,
    );
    process.exit(1);
  }
}

console.log(`[check-site-slug] businessSlug = "${slug}"`);
