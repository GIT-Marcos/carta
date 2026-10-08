import { loadEnv } from '../lib/env.js';
import { info, success, warn } from '../lib/logger.js';
import { createDataClient, getBusinessBySlug, setPanelAccess } from '../lib/tenants.js';
import { isValidSlug } from '../lib/validate.js';

export interface SetPanelAccessOptions {
  slug: string;
  until?: string;
  months?: string;
  force?: boolean;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MIN_MONTHS = 6;

function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

function monthsBetween(from: Date, to: Date): number {
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (to.getDate() < from.getDate()) months -= 1;
  return months;
}

export async function setPanelAccessCmd(opts: SetPanelAccessOptions): Promise<void> {
  if (!isValidSlug(opts.slug)) throw new Error('Slug inválido: solo minúsculas, números y guiones');
  if (!opts.until && !opts.months) throw new Error('Indicá --until <YYYY-MM-DD> o --months <n>');
  if (opts.until && opts.months) throw new Error('Usá --until o --months, no ambos');

  const today = new Date();
  let until: Date;

  if (opts.until) {
    if (!DATE_RE.test(opts.until)) throw new Error('--until inválido: formato YYYY-MM-DD');
    const [y, m, d] = opts.until.split('-').map(Number);
    until = new Date(y, m - 1, d);
    if (formatDate(until) !== opts.until) throw new Error('--until es una fecha inválida');
  } else {
    const months = Number(opts.months);
    if (!Number.isInteger(months) || months <= 0) throw new Error('--months debe ser un entero positivo');
    until = addMonths(today, months);
  }

  const termMonths = monthsBetween(today, until);
  if (termMonths < MIN_MONTHS) {
    if (!opts.force) {
      throw new Error(
        `El plazo (${termMonths} meses hasta ${formatDate(until)}) es menor al mínimo de ${MIN_MONTHS} meses. Usá --force para forzarlo.`,
      );
    }
    warn(`Plazo de ${termMonths} meses (menor al mínimo de ${MIN_MONTHS}); forzado con --force`);
  }

  const { url, secretKey } = loadEnv();
  const db = createDataClient(url, secretKey);

  const business = await getBusinessBySlug(db, opts.slug);
  if (!business) throw new Error(`No existe el negocio "${opts.slug}"`);

  await setPanelAccess(db, business.id, formatDate(until));
  success(`Acceso al panel de "${opts.slug}" habilitado hasta ${formatDate(until)} (recordatorio reseteado).`);
  info(`Para cortar el acceso (si corresponde): npm run ops -- suspend-panel --slug ${opts.slug}`);
}
