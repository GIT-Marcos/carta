import { loadEnv } from '../lib/env.js';
import { success } from '../lib/logger.js';
import { createDataClient, getBusinessBySlug, setPanelEnabled } from '../lib/businesses.js';
import { isValidSlug } from '../lib/validate.js';

export interface SuspendPanelOptions {
  slug: string;
}

export async function suspendPanel(opts: SuspendPanelOptions): Promise<void> {
  if (!isValidSlug(opts.slug)) throw new Error('Slug inválido: solo minúsculas, números y guiones');

  const { url, secretKey } = loadEnv();
  const db = createDataClient(url, secretKey);

  const business = await getBusinessBySlug(db, opts.slug);
  if (!business) throw new Error(`No existe el negocio "${opts.slug}"`);

  await setPanelEnabled(db, business.id, false);
  success(`Acceso al panel suspendido para "${opts.slug}". El sitio público sigue con la última carta.`);
}
