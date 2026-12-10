import { createAdminClient, getUserByEmail, inviteUser } from '../lib/auth.js';
import { loadAcceptInviteUrl, loadEnv } from '../lib/env.js';
import { success } from '../lib/logger.js';
import { isValidEmail } from '../lib/validate.js';

export interface ResendInviteOptions {
  email: string;
}

export async function resendInvite(opts: ResendInviteOptions): Promise<void> {
  if (!isValidEmail(opts.email)) throw new Error('Email inválido');

  const { url, secretKey } = loadEnv();
  const admin = createAdminClient(url, secretKey);

  const user = await getUserByEmail(admin, opts.email);
  if (!user) throw new Error(`No existe el usuario ${opts.email}`);
  if (user.email_confirmed_at) {
    throw new Error(`El usuario ${opts.email} ya confirmó su cuenta; usá reset-password`);
  }

  await inviteUser(admin, opts.email, loadAcceptInviteUrl());
  success(`Invitación reenviada a ${opts.email} — definirá su propia password`);
}
