import { createAdminClient } from '../lib/auth.js';
import { loadEnv } from '../lib/env.js';
import { success } from '../lib/logger.js';
import { isValidEmail } from '../lib/validate.js';

export interface SetupNotifyOptions {
  email: string;
  mailerooKey: string;
  from: string;
}

export async function setupNotifyCmd(opts: SetupNotifyOptions): Promise<void> {
  if (!isValidEmail(opts.email)) throw new Error('--email inválido');
  if (!isValidEmail(opts.from)) {
    throw new Error('--from inválido: usá una dirección sobre el dominio provisto por Maileroo');
  }
  if (!opts.mailerooKey.trim()) throw new Error('Falta --maileroo-key');

  const { url, secretKey } = loadEnv();
  const admin = createAdminClient(url, secretKey);

  async function setSecret(name: string, value: string): Promise<void> {
    const { error } = await admin.rpc('set_app_secret', { p_name: name, p_value: value });
    if (error) throw new Error(`Error creando ${name}: ${error.message}`);
  }

  await setSecret('maileroo_api_key', opts.mailerooKey);
  await setSecret('panel_notify_email', opts.email);
  await setSecret('panel_notify_from', opts.from);

  success(
    `Secrets de aviso listos: maileroo_api_key, panel_notify_email (${opts.email}), panel_notify_from (${opts.from})`,
  );
}
