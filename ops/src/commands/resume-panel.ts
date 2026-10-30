import { loadEnv } from '../lib/env.js';
import { success } from '../lib/logger.js';
import { createDataClient, getBusinessBySlug, setPanelEnabled } from '../lib/businesses.js';
import { isValidSlug } from '../lib/validate.js';

export interface ResumePanelOptions {
  slug: string;
}

export async function resumePanel(opts: ResumePanelOptions): Promise<void> {
  if (!isValidSlug(opts.slug)) throw new Error('Slug inválido: solo minúsculas, números y guiones');

  const { url, secretKey } = loadEnv();
  const db = createDataClient(url, secretKey);

  const business = await getBusinessBySlug(db, opts.slug);
  if (!business) throw new Error(`No existe el negocio "${opts.slug}"`);

  await setPanelEnabled(db, business.id, true);
  success(`Acceso al panel habilitado para "${opts.slug}".`);
}
