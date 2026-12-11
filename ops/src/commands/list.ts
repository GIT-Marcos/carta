import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient, listAllUsers } from '../lib/auth.js';
import { loadEnv } from '../lib/env.js';
import { info, table } from '../lib/logger.js';
import {
  createDataClient,
  listAllMemberships,
  listBusinesses,
  type BusinessRow,
} from '../lib/businesses.js';

export interface ListOptions {
  slug?: string;
  panelDue?: boolean;
  pendingInvites?: boolean;
}

function localTodayISO(): string {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function calendarDaysBetween(fromISO: string, toISO: string): number {
  const [fy, fm, fd] = fromISO.split('-').map(Number);
  const [ty, tm, td] = toISO.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

function panelLabel(business: BusinessRow): string {
  const until = business.panel_access_until;
  if (!until) return business.panel_access_enabled ? '-' : 'suspendido';
  const today = localTodayISO();
  if (until === today) return `vence hoy (${until})`;
  if (until < today) return `vencido (${until})`;
  if (!business.panel_access_enabled) return 'suspendido';
  return `vence en ${calendarDaysBetween(today, until)} d (${until})`;
}

function isPanelDue(business: BusinessRow): boolean {
  return business.panel_access_until !== null && business.panel_access_until <= localTodayISO();
}

export async function list(opts: ListOptions): Promise<void> {
  if (opts.pendingInvites && opts.panelDue) {
    throw new Error('--pending-invites no se combina con --panel-due');
  }
  const { url, secretKey } = loadEnv();
  const admin = createAdminClient(url, secretKey);
  const db = createDataClient(url, secretKey);

  if (opts.pendingInvites) {
    await listPendingInvites(admin, db, opts.slug);
    return;
  }

  let businesses = opts.slug
    ? (await listBusinesses(db)).filter((b) => b.slug === opts.slug)
    : await listBusinesses(db);

  if (opts.panelDue) {
    businesses = businesses
      .filter(isPanelDue)
      .sort((a, b) => (a.panel_access_until ?? '').localeCompare(b.panel_access_until ?? ''));
  }

  if (businesses.length === 0) {
    const emptyMessage = opts.panelDue
      ? 'No hay cobros vencidos ni que vencen hoy'
      : opts.slug
        ? `No existe el negocio "${opts.slug}"`
        : 'No hay negocios registrados';
    info(emptyMessage);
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

async function listPendingInvites(
  admin: SupabaseClient,
  db: SupabaseClient,
  slug?: string,
): Promise<void> {
  const memberships = await listAllMemberships(db);
  const businesses = await listBusinesses(db);
  if (slug && !businesses.some((b) => b.slug === slug)) {
    info(`No existe el negocio "${slug}"`);
    return;
  }
  const users = await listAllUsers(admin);
  const businessById = new Map(businesses.map((b) => [b.id, b]));
  const businessIdByUserId = new Map(memberships.map((m) => [m.user_id, m.business_id]));

  const rows = users
    .filter((u) => Boolean(u.invited_at) && !u.email_confirmed_at)
    .map((u) => {
      const business = businessById.get(businessIdByUserId.get(u.id) ?? -1);
      return {
        email: u.email ?? u.id,
        slug: business?.slug ?? '-',
        invitedAt: u.invited_at ?? '-',
        lastSignInAt: u.last_sign_in_at ?? '-',
      };
    })
    .filter((row) => !slug || row.slug === slug)
    .sort((a, b) => a.slug.localeCompare(b.slug) || a.email.localeCompare(b.email));

  if (rows.length === 0) {
    info('No hay invitaciones pendientes');
    return;
  }
  table(
    ['email', 'negocio', 'invited_at', 'last_sign_in_at'],
    rows.map((row) => [row.email, row.slug, row.invitedAt, row.lastSignInAt]),
  );
}