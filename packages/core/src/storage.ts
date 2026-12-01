export function storagePublicUrl(supabaseUrl: string, bucket: string, path: string): string {
  const base = supabaseUrl.replace(/\/+$/, '');
  return `${base}/storage/v1/object/public/${bucket}/${path}`;
}

export function cardImagePath(path: string): string {
  const slash = path.lastIndexOf('/');
  const dot = path.lastIndexOf('.');
  if (dot > slash) return `${path.slice(0, dot)}-card${path.slice(dot)}`;
  return `${path}-card`;
}
