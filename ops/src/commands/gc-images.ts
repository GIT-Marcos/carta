import { createAdminClient } from '../lib/auth.js';
import { loadEnv } from '../lib/env.js';
import { findOrphanImages, removeFiles } from '../lib/images.js';
import { info, success, table, warn } from '../lib/logger.js';
import { createDataClient } from '../lib/businesses.js';

export interface GcImagesOptions {
  yes?: boolean;
}

export async function gcImagesCmd(opts: GcImagesOptions): Promise<void> {
  const { url, secretKey } = loadEnv();
  const admin = createAdminClient(url, secretKey);
  const db = createDataClient(url, secretKey);

  const orphans = await findOrphanImages(admin, db);

  if (orphans.length === 0) {
    info('No hay imágenes huérfanas (sin referencia y con ≥ 48 h).');
    return;
  }

  table(
    ['archivo', 'creado'],
    orphans.map((orphan) => [orphan.name, orphan.createdAt]),
  );

  if (!opts.yes) {
    info(`\n${orphans.length} huérfana(s). Volvé a correr con --yes para borrarlas.`);
    return;
  }

  const { removed, failed } = await removeFiles(admin, orphans.map((orphan) => orphan.name));
  success(`Borradas ${removed.length} de ${orphans.length} imágenes huérfanas.`);
  if (failed.length > 0) warn(`No se pudieron borrar ${failed.length}:\n${failed.join('\n')}`);
}
