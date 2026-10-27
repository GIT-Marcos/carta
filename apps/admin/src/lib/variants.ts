import { supabase } from './supabase';
import type { Variant } from './types';

const TABLE = 'variants';

export async function listVariants(businessId: number): Promise<Variant[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('id, business_id, product_id, name, image_path, price, is_active, is_available')
    .eq('business_id', businessId)
    .order('id');
  if (error) throw error;
  return (data ?? []) as Variant[];
}
