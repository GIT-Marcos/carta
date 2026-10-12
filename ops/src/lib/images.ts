import type { SupabaseClient } from '@supabase/supabase-js';

export const PRODUCT_IMAGES_BUCKET = 'product-images';
export const MIN_ORPHAN_AGE_MS = 48 * 60 * 60 * 1000;

const LIST_PAGE_SIZE = 1000;
const MAX_LIST_PAGES = 1000;
const REMOVE_BATCH_SIZE = 1000;

export interface StorageFile {
  name: string;
  createdAt: string | null;
}

export interface OrphanImage {
  name: string;
  createdAt: string;
}

export interface RemoveResult {
  removed: string[];
  failed: string[];
}

interface ListEntry {
  id: string | null;
  name: string;
  created_at: string | null;
}

async function listFolder(admin: SupabaseClient, path: string): Promise<ListEntry[]> {
  const entries: ListEntry[] = [];
  for (let page = 0; page < MAX_LIST_PAGES; page++) {
    const { data, error } = await admin.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .list(path, { limit: LIST_PAGE_SIZE, offset: page * LIST_PAGE_SIZE });
    if (error) throw new Error(`Error listando "${path || '/'}": ${error.message}`);
    const batch = (data ?? []) as ListEntry[];
    entries.push(...batch);
    if (batch.length < LIST_PAGE_SIZE) return entries;
  }
  throw new Error(`listFolder: se superó el máximo de páginas en "${path || '/'}"`);
}

async function walk(admin: SupabaseClient, path: string, files: StorageFile[]): Promise<void> {
  const entries = await listFolder(admin, path);
  for (const entry of entries) {
    const fullPath = path ? `${path}/${entry.name}` : entry.name;
    if (entry.id === null) {
      await walk(admin, fullPath, files);
    } else {
      files.push({ name: fullPath, createdAt: entry.created_at });
    }
  }
}

export async function listAllFiles(admin: SupabaseClient): Promise<StorageFile[]> {
  const files: StorageFile[] = [];
  await walk(admin, '', files);
  return files;
}

export async function listReferencedPaths(db: SupabaseClient): Promise<Set<string>> {
  const [products, variants, businesses] = await Promise.all([
    db.from('products').select('image_path').not('image_path', 'is', null),
    db.from('variants').select('image_path').not('image_path', 'is', null),
    db.from('businesses').select('logo_path').not('logo_path', 'is', null),
  ]);

  if (products.error) throw new Error(`Error consultando products.image_path: ${products.error.message}`);
  if (variants.error) throw new Error(`Error consultando variants.image_path: ${variants.error.message}`);
  if (businesses.error) throw new Error(`Error consultando businesses.logo_path: ${businesses.error.message}`);

  const paths = new Set<string>();
  for (const row of products.data ?? []) if (row.image_path) paths.add(row.image_path);
  for (const row of variants.data ?? []) if (row.image_path) paths.add(row.image_path);
  for (const row of businesses.data ?? []) if (row.logo_path) paths.add(row.logo_path);
  return paths;
}

export async function findOrphanImages(admin: SupabaseClient, db: SupabaseClient): Promise<OrphanImage[]> {
  const files = await listAllFiles(admin);
  const referenced = await listReferencedPaths(db);
  const cutoff = Date.now() - MIN_ORPHAN_AGE_MS;

  return files.filter((file): file is OrphanImage => {
    if (!file.createdAt) return false;
    const createdAt = new Date(file.createdAt).getTime();
    if (Number.isNaN(createdAt)) return false;
    return createdAt < cutoff && !referenced.has(file.name);
  });
}

export async function removeFiles(admin: SupabaseClient, names: string[]): Promise<RemoveResult> {
  const removed: string[] = [];
  const failed: string[] = [];

  for (let i = 0; i < names.length; i += REMOVE_BATCH_SIZE) {
    const batch = names.slice(i, i + REMOVE_BATCH_SIZE);
    const { data, error } = await admin.storage.from(PRODUCT_IMAGES_BUCKET).remove(batch);
    if (error) {
      failed.push(...batch);
      continue;
    }
    const removedNames = new Set((data ?? []).map((file) => file.name));
    for (const name of batch) {
      if (removedNames.has(name)) removed.push(name);
      else failed.push(name);
    }
  }

  return { removed, failed };
}
