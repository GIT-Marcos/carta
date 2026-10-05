import { storagePublicUrl } from '@pedidos/core';

export const IMAGE_BUCKET = 'product-images';

export function imageUrl(path: string | null): string | null {
  if (!path) return null;
  return storagePublicUrl(import.meta.env.PUBLIC_SUPABASE_URL, IMAGE_BUCKET, path);
}
