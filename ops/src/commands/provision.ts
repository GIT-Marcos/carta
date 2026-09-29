import { createAdminClient, createUser, getUserByEmail, inviteUser } from '../lib/auth.js';
import { loadEnv } from '../lib/env.js';
import { info, success } from '../lib/logger.js';
import { createDataClient, addMembership, upsertBusiness } from '../lib/tenants.js';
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

  const { url, serviceRoleKey } = loadEnv();
  const admin = createAdminClient(url, serviceRoleKey);
  const db = createDataClient(url, serviceRoleKey);

  info(`Provisioning del negocio "${opts.name}" (${opts.slug})`);

  const businessId = await upsertBusiness(db, opts.slug, {
    name: opts.name,
    whatsapp: opts.whatsapp ?? null,
    instagram: opts.instagram ?? null,
  });
  success(`Negocio listo: ${opts.slug} (id ${businessId})`);

  let user = await getUserByEmail(admin, opts.email);
  if (user) {
    info(`Usuario existente reutilizado: ${opts.email}`);
  } else {
    user = opts.password
      ? await createUser(admin, opts.email, opts.password)
      : await inviteUser(admin, opts.email);
    if (opts.password) {
      success(`Usuario creado con password inicial (email confirmado): ${opts.email}`);
    } else {
      success(`Invitación enviada a ${opts.email} — definirá su propia password`);
    }
  }

  await addMembership(db, user.id, businessId);
  success(`Miembro agregado: ${opts.email} → ${opts.slug}`);
}