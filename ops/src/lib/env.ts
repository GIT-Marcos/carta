import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MONOREPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

function loadDotEnv(path: string): void {
  let content: string;
  try {
    content = readFileSync(path, 'utf8');
  } catch {
    return;
  }
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim();
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

export interface Env {
  url: string;
  secretKey: string;
}

export function loadEnv(): Env {
  loadDotEnv(resolve(MONOREPO_ROOT, '.env'));
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url) throw new Error('Falta SUPABASE_URL en .env');
  if (!secretKey) {
    throw new Error('Falta SUPABASE_SECRET_KEY en .env (secret key sb_secret_...; solo scripts de operación del desarrollador; jamás PUBLIC_ ni en el frontend)');
  }
  return { url, secretKey };
}

export function loadAcceptInviteUrl(): string {
  loadDotEnv(resolve(MONOREPO_ROOT, '.env'));
  const raw = process.env.ADMIN_URL;
  if (!raw || !raw.trim()) {
    throw new Error('Falta ADMIN_URL en .env (URL pública del panel, sin barra final; requerida para enviar invitaciones)');
  }
  const base = raw.trim().replace(/\/+$/, '');
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw new Error('ADMIN_URL inválida: usá una URL completa con http:// o https://');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('ADMIN_URL inválida: usá una URL completa con http:// o https://');
  }
  return `${base}/accept-invite`;
}