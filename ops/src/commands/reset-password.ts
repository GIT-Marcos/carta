import { createAdminClient, getUserByEmail, updateUserPassword } from '../lib/auth.js';
import { loadEnv } from '../lib/env.js';
import { success, warn } from '../lib/logger.js';
import { generatePassword, isValidEmail } from '../lib/validate.js';

export interface ResetPasswordOptions {
  email: string;
}

export async function resetPassword(opts: ResetPasswordOptions): Promise<void> {
  if (!isValidEmail(opts.email)) throw new Error('Email inválido');

  const { url, serviceRoleKey } = loadEnv();
  const admin = createAdminClient(url, serviceRoleKey);

  const user = await getUserByEmail(admin, opts.email);
  if (!user) throw new Error(`No existe el usuario ${opts.email}`);

  const password = generatePassword();
  await updateUserPassword(admin, user.id, password);

  success(`Nueva password generada para ${opts.email}: ${password}`);
  warn('Entregala de forma segura; no se vuelve a mostrar.');
}