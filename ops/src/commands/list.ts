import { createAdminClient, listAllUsers } from '../lib/auth.js';
import { loadEnv } from '../lib/env.js';
import { info, table } from '../lib/logger.js';
import {
  createDataClient,
  listAllMemberships,
  listBusinesses,
  type BusinessRow,
} from '../lib/tenants.js';

export interface ListOptions {
  slug?: string;
}

function panelLabel(business: BusinessRow): string {
  if (!business.panel_access_enabled) return 'suspendido';
  if (!business.panel_access_until) return '-';
  const [y, m, d] = business.panel_access_until.split('-').map(Number);
  const until = new Date(y, m - 1, d);
  const days = Math.ceil((until.getTime() - Date.now()) / 86_400_000);
  if (days < 0) return `vencido (${business.panel_access_until})`;
  return `vence en ${days} d (${business.panel_access_until})`;
}

export async function list(opts: ListOptions): Promise<void> {
  const { url, secretKey } = loadEnv();
  const admin = createAdminClient(url, secretKey);
  const db = createDataClient(url, secretKey);

  const businesses = opts.slug
    ? (await listBusinesses(db)).filter((b) => b.slug === opts.slug)
    : await listBusinesses(db);

  if (businesses.length === 0) {
    info(opts.slug ? `No existe el negocio "${opts.slug}"` : 'No hay negocios registrados');
    return;
  }

  const users = await listAllUsers(admin);
  const emailByUserId = new Map(users.map((u) => [u.id, u.email ?? u.id]));

  const memberships = await listAllMemberships(db);
  const userIdsByBusiness = new Map<number, string[]>();
  for (const membership of memberships) {
    const ids = userIdsByBusiness.get(membership.business_id) ?? [];
    ids.push(membership.user_id);
    userIdsByBusiness.set(membership.business_id, ids);
  }

  const rows: string[][] = businesses.map((b) => {
    const emails = (userIdsByBusiness.get(b.id) ?? [])
      .map((id) => emailByUserId.get(id) ?? id)
      .join(', ');
    return [
      String(b.id),
      b.slug,
      b.name,
      b.whatsapp ?? '-',
      b.instagram ?? '-',
      panelLabel(b),
      emails,
    ];
  });

  table(['id', 'slug', 'name', 'whatsapp', 'instagram', 'panel', 'miembros'], rows);
}