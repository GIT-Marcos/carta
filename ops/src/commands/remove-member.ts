import { createAdminClient, getUserByEmail } from '../lib/auth.js';
import { loadEnv } from '../lib/env.js';
import { info, success, warn } from '../lib/logger.js';
import { createDataClient, getBusinessBySlug, getMembership, removeMembership } from '../lib/tenants.js';
import { isValidEmail, isValidSlug } from '../lib/validate.js';

export interface RemoveMemberOptions {
  slug: string;
  email: string;
}

export async function removeMember(opts: RemoveMemberOptions): Promise<void> {
  if (!isValidSlug(opts.slug)) throw new Error('Slug inválido: solo minúsculas, números y guiones');
  if (!isValidEmail(opts.email)) throw new Error('Email inválido');

  const { url, serviceRoleKey } = loadEnv();
  const admin = createAdminClient(url, serviceRoleKey);
  const db = createDataClient(url, serviceRoleKey);

  const business = await getBusinessBySlug(db, opts.slug);
  if (!business) throw new Error(`El negocio "${opts.slug}" no existe`);

  const user = await getUserByEmail(admin, opts.email);
  if (!user) throw new Error(`No existe el usuario ${opts.email}`);

  const membership = await getMembership(db, user.id, business.id);
  if (!membership) {
    warn(`${opts.email} no es miembro de ${opts.slug}`);
    return;
  }

  await removeMembership(db, user.id, business.id);
  success(`Acceso removido: ${opts.email} → ${opts.slug}`);
  info('La cuenta Auth del usuario se conserva.');
}