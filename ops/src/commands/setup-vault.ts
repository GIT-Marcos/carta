import { createAdminClient } from '../lib/auth.js';
import { loadEnv } from '../lib/env.js';
import { info, success } from '../lib/logger.js';

export interface SetupVaultOptions {
  url?: string;
  secretKey?: string;
}

export async function setupVaultCmd(opts: SetupVaultOptions = {}): Promise<void> {
  const env = loadEnv();
  const url = opts.url ?? env.url;
  const secretKey = opts.secretKey ?? env.secretKey;

  const admin = createAdminClient(url, secretKey);
  const storageUrl = `${url}/storage/v1`;

  info('Configurando secrets de Vault para el GC de imágenes...');
  const { error: urlErr } = await admin.rpc('set_storage_secret', {
    p_name: 'storage_service_url',
    p_value: storageUrl,
  });
  if (urlErr) throw new Error(`Error creando storage_service_url: ${urlErr.message}`);

  const { error: keyErr } = await admin.rpc('set_storage_secret', {
    p_name: 'storage_service_key',
    p_value: secretKey,
  });
  if (keyErr) throw new Error(`Error creando storage_service_key: ${keyErr.message}`);

  success(`Secrets listos: storage_service_url (${storageUrl}) y storage_service_key`);
}
