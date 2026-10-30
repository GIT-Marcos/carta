import { supabase } from './supabase';
import type { Presentation } from './types';

const TABLE = 'presentations';

export async function listPresentations(businessId: number): Promise<Presentation[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('id, business_id, product_id, name, price, is_active, is_available')
    .eq('business_id', businessId)
    .order('id');
  if (error) throw error;
  return (data ?? []) as Presentation[];
}
