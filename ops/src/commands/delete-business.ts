import { createAdminClient, deleteUser } from '../lib/auth.js';
import { loadEnv } from '../lib/env.js';
import { info, success, warn } from '../lib/logger.js';
import {
  createDataClient,
  deleteBusinessData,
  getBusinessBySlug,
  listMembershipsByBusiness,
  listMembershipsByUser,
} from '../lib/tenants.js';
import { isValidSlug } from '../lib/validate.js';

export interface DeleteBusinessOptions {
  slug: string;
  yes?: boolean;
}

export async function deleteBusinessCmd(opts: DeleteBusinessOptions): Promise<void> {
  if (!opts.yes) throw new Error('Confirmación requerida: agrega --yes (irreversible)');
  if (!isValidSlug(opts.slug)) throw new Error('Slug inválido: solo minúsculas, números y guiones');

  const { url, serviceRoleKey } = loadEnv();
  const admin = createAdminClient(url, serviceRoleKey);
  const db = createDataClient(url, serviceRoleKey);

  const business = await getBusinessBySlug(db, opts.slug);
  if (!business) throw new Error(`El negocio "${opts.slug}" no existe`);

  const memberships = await listMembershipsByBusiness(db, business.id);
  const userIds = memberships.map((m) => m.user_id);

  info(`Borrando negocio ${opts.slug} (id ${business.id})...`);
  await deleteBusinessData(db, business.id);
  success('Datos del negocio eliminados (transacción ordenada)');

  let deleted = 0;
  let kept = 0;
  for (const userId of userIds) {
    const others = await listMembershipsByUser(db, userId);
    if (others.length === 0) {
      await deleteUser(admin, userId);
      deleted += 1;
      success(`Cuenta Auth borrada: ${userId}`);
    } else {
      kept += 1;
      warn(`Cuenta Auth conservada (pertenece a ${others.length} otro(s) negocio(s)): ${userId}`);
    }
  }

  success(`Usuarios Auth borrados: ${deleted}; conservados: ${kept}`);
}