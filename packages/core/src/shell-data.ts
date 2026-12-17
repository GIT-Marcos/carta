import type { SupabaseClient } from '@supabase/supabase-js';
import type { Business } from './types.ts';

// Datos del shell público que el build hornea en el <head> (metadata SEO base).
// Columnas ⊆ del grant anon de `businesses` (init.sql:616): el build consulta
// con la publishable key, así que cualquier columna extra rompería con
// grant violation. La tabla no tiene `is_active`: un negocio inexistente
// o sin fila devuelve `null` y el helper falla el build.
export type BusinessShellData = Pick<
  Business,
  'id' | 'name' | 'slug' | 'whatsapp' | 'instagram' | 'logo_path' | 'address' | 'locality'
>;

// Fail-fast: error de Supabase o negocio ausente → excepción con el slug en el
// mensaje. El build no hornea metadata genérica (criterio 3 del brief).
export async function fetchBusinessForShell(
  supabase: SupabaseClient,
  businessSlug: string,
): Promise<BusinessShellData> {
  const { data, error } = await supabase
    .from('businesses')
    .select('id, name, slug, whatsapp, instagram, logo_path, address, locality')
    .eq('slug', businessSlug)
    .maybeSingle();
  if (error) {
    throw new Error(`No se pudo leer el negocio "${businessSlug}" para el shell: ${error.message}`);
  }
  if (!data) {
    throw new Error(`Negocio "${businessSlug}" no encontrado: el build no hornea metadata genérica.`);
  }
  return data as BusinessShellData;
}
