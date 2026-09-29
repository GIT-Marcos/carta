import { createAdminClient, listAllUsers } from '../lib/auth.js';
import { loadEnv } from '../lib/env.js';
import { info, table } from '../lib/logger.js';
import {
  createDataClient,
  listBusinesses,
  listMembershipsByBusiness,
} from '../lib/tenants.js';

export interface ListOptions {
  slug?: string;
}

export async function list(opts: ListOptions): Promise<void> {
  const { url, serviceRoleKey } = loadEnv();
  const admin = createAdminClient(url, serviceRoleKey);
  const db = createDataClient(url, serviceRoleKey);

  const businesses = opts.slug
    ? (await listBusinesses(db)).filter((b) => b.slug === opts.slug)
    : await listBusinesses(db);

  if (businesses.length === 0) {
    info(opts.slug ? `No existe el negocio "${opts.slug}"` : 'No hay negocios registrados');
    return;
  }

  const users = await listAllUsers(admin);
  const emailByUserId = new Map(users.map((u) => [u.id, u.email ?? u.id]));

  const rows: string[][] = [];
  for (const b of businesses) {
    const memberships = await listMembershipsByBusiness(db, b.id);
    const emails = memberships
      .map((m) => emailByUserId.get(m.user_id) ?? m.user_id)
      .join(', ');
    rows.push([String(b.id), b.slug, b.name, b.whatsapp ?? '-', b.instagram ?? '-', emails]);
  }

  table(['id', 'slug', 'name', 'whatsapp', 'instagram', 'miembros'], rows);
}