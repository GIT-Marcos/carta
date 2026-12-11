import { createAdminClient, createUser, getUserByEmail, inviteUser } from '../lib/auth.js';
import { loadAcceptInviteUrl, loadEnv } from '../lib/env.js';
import { info, success } from '../lib/logger.js';
import {
  addMembership,
  createDataClient,
  getBusinessBySlug,
  listMembershipsWithBusinessByUser,
  membershipConflictError,
} from '../lib/businesses.js';
import { isValidEmail, isValidSlug } from '../lib/validate.js';

export interface AddMemberOptions {
  slug: string;
  email: string;
  password?: string;
}

export async function addMember(opts: AddMemberOptions): Promise<void> {
  if (!isValidSlug(opts.slug)) throw new Error('Slug inválido: solo minúsculas, números y guiones');
  if (!isValidEmail(opts.email)) throw new Error('Email inválido');

  const { url, secretKey } = loadEnv();
  const admin = createAdminClient(url, secretKey);
  const db = createDataClient(url, secretKey);

  const business = await getBusinessBySlug(db, opts.slug);
  if (!business) throw new Error(`El negocio "${opts.slug}" no existe (provicionalo primero)`);

  let user = await getUserByEmail(admin, opts.email);
  if (user) {
    if (opts.password) {
      throw new Error('El usuario ya existe; --password solo aplica a usuarios nuevos. Usá ops reset-password.');
    }
    const memberships = await listMembershipsWithBusinessByUser(db, user.id);
    const conflict = memberships.find((m) => m.business_id !== business.id);
    if (conflict) throw membershipConflictError(conflict.slug);
    if (memberships.some((m) => m.business_id === business.id)) {
      info(`${opts.email} ya es miembro de ${opts.slug}; no se envió email`);
      return;
    }
    info(`Usuario existente reutilizado: ${opts.email}`);
  } else {
    user = opts.password
      ? await createUser(admin, opts.email, opts.password)
      : await inviteUser(admin, opts.email, loadAcceptInviteUrl());
    if (opts.password) {
      success(`Usuario creado con password inicial (email confirmado): ${opts.email}`);
    } else {
      success(`Invitación enviada a ${opts.email} — definirá su propia password`);
    }
  }

  await addMembership(db, user.id, business.id);
  success(`Miembro agregado: ${opts.email} → ${opts.slug}`);
}