import { createAdminClient, createUser, getUserByEmail, inviteUser } from '../lib/auth.js';
import { loadAcceptInviteUrl, loadEnv } from '../lib/env.js';
import { info, success } from '../lib/logger.js';
import {
  createDataClient,
  addMembership,
  getBusinessBySlug,
  listMembershipsWithBusinessByUser,
  membershipConflictError,
  upsertBusiness,
} from '../lib/businesses.js';
import {
  isValidEmail,
  isValidInstagram,
  isValidSlug,
  isValidWhatsapp,
} from '../lib/validate.js';

export interface ProvisionOptions {
  slug: string;
  name: string;
  email: string;
  password?: string;
  whatsapp?: string;
  instagram?: string;
}

export async function provision(opts: ProvisionOptions): Promise<void> {
  if (!isValidSlug(opts.slug)) throw new Error('Slug inválido: solo minúsculas, números y guiones');
  if (!opts.name.trim()) throw new Error('Falta --name');
  if (!isValidEmail(opts.email)) throw new Error('Email inválido');
  if (opts.whatsapp !== undefined && !isValidWhatsapp(opts.whatsapp)) {
    throw new Error('WhatsApp inválido: formato internacional +5491122334455');
  }
  if (opts.instagram !== undefined && !isValidInstagram(opts.instagram)) {
    throw new Error('Instagram inválido: handle sin @, 1-30 caracteres (letras, números, punto, guion bajo)');
  }

  const { url, secretKey } = loadEnv();
  const admin = createAdminClient(url, secretKey);
  const db = createDataClient(url, secretKey);

  info(`Provisioning del negocio "${opts.name}" (${opts.slug})`);

  const target = await getBusinessBySlug(db, opts.slug);
  const targetId = target?.id;

  let user = await getUserByEmail(admin, opts.email);
  let alreadyMember = false;
  if (user) {
    if (opts.password) {
      throw new Error('El usuario ya existe; --password solo aplica a usuarios nuevos. Usá ops reset-password.');
    }
    const memberships = await listMembershipsWithBusinessByUser(db, user.id);
    const conflict = memberships.find((m) => m.business_id !== targetId);
    if (conflict) throw membershipConflictError(conflict.slug);
    alreadyMember =
      targetId !== undefined && memberships.some((m) => m.business_id === targetId);
    info(
      alreadyMember
        ? `${opts.email} ya es miembro de ${opts.slug}; no se envió email`
        : `Usuario existente reutilizado: ${opts.email}`,
    );
  }

  const businessId = await upsertBusiness(db, opts.slug, {
    name: opts.name,
    whatsapp: opts.whatsapp ?? null,
    instagram: opts.instagram ?? null,
  });
  success(`Negocio listo: ${opts.slug} (id ${businessId})`);

  if (!user) {
    user = opts.password
      ? await createUser(admin, opts.email, opts.password)
      : await inviteUser(admin, opts.email, loadAcceptInviteUrl());
    if (opts.password) {
      success(`Usuario creado con password inicial (email confirmado): ${opts.email}`);
    } else {
      success(`Invitación enviada a ${opts.email} — definirá su propia password`);
    }
  }

  await addMembership(db, user.id, businessId);
  if (alreadyMember) {
    info(`Membresía sin cambios: ${opts.email} → ${opts.slug}`);
  } else {
    success(`Miembro agregado: ${opts.email} → ${opts.slug}`);
  }
}