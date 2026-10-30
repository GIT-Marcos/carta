import { loadEnv } from '../lib/env.js';
import { success, warn } from '../lib/logger.js';
import { createDataClient, getBusinessBySlug, updateBusiness } from '../lib/businesses.js';
import { isValidInstagram, isValidSiteUrl, isValidSlug, isValidWhatsapp } from '../lib/validate.js';

export interface UpdateBusinessOptions {
  slug: string;
  name?: string;
  whatsapp?: string;
  instagram?: string;
  siteUrl?: string;
}

export async function updateBusinessCmd(opts: UpdateBusinessOptions): Promise<void> {
  if (!isValidSlug(opts.slug)) throw new Error('Slug inválido: solo minúsculas, números y guiones');
  if (opts.name !== undefined && !opts.name.trim()) throw new Error('--name no puede ser vacío');
  if (opts.whatsapp !== undefined && !isValidWhatsapp(opts.whatsapp)) {
    throw new Error('WhatsApp inválido: formato internacional +5491122334455');
  }
  if (opts.instagram !== undefined && !isValidInstagram(opts.instagram)) {
    throw new Error('Instagram inválido: handle sin @, 1-30 caracteres (letras, números, punto, guion bajo)');
  }
  if (opts.siteUrl !== undefined && !isValidSiteUrl(opts.siteUrl)) {
    throw new Error('--site-url inválido: debe ser una URL https:// sin espacios');
  }

  const { url, secretKey } = loadEnv();
  const db = createDataClient(url, secretKey);

  const business = await getBusinessBySlug(db, opts.slug);
  if (!business) throw new Error(`El negocio "${opts.slug}" no existe`);

  const patch: { name?: string; whatsapp?: string | null; instagram?: string | null; site_url?: string | null } = {};
  if (opts.name !== undefined) patch.name = opts.name.trim();
  if (opts.whatsapp !== undefined) patch.whatsapp = opts.whatsapp || null;
  if (opts.instagram !== undefined) patch.instagram = opts.instagram || null;
  if (opts.siteUrl !== undefined) patch.site_url = opts.siteUrl;

  if (Object.keys(patch).length === 0) {
    warn('No se indicaron campos para actualizar (--name, --whatsapp, --instagram, --site-url)');
    return;
  }

  await updateBusiness(db, business.id, patch);
  success(`Negocio ${opts.slug} actualizado`);
}