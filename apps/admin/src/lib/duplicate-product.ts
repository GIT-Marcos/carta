import { supabase } from './supabase';
import { listPresentations } from './presentations';
import type { Product } from './types';

const PRODUCT_SELECT =
  'id, business_id, category_id, name, description, image_path, dietary_tags, allergens, sort_order, is_active, is_available';

export interface DuplicateProductResult {
  product: Product;
  copiedPresentations: number;
  failedPresentations: number;
}

export async function duplicateProduct(
  source: Product,
  newName: string,
  businessId: number,
): Promise<DuplicateProductResult> {
  const allPresentations = await listPresentations(businessId);
  const sourcePresentations = allPresentations.filter((presentation) => presentation.product_id === source.id);

  const { data, error } = await supabase
    .from('products')
    .insert({
      business_id: businessId,
      name: newName,
      category_id: source.category_id,
      description: source.description,
      dietary_tags: source.dietary_tags,
      allergens: source.allergens,
      is_active: false,
      is_available: false,
    })
    .select(PRODUCT_SELECT)
    .single();
  if (error) throw error;
  const product = data as Product;

  let copiedPresentations = 0;
  let failedPresentations = 0;

  for (const presentation of sourcePresentations) {
    try {
      const { error: presentationError } = await supabase.from('presentations').insert({
        business_id: businessId,
        product_id: product.id,
        name: presentation.name,
        price: presentation.price,
        is_active: presentation.is_active,
        is_available: presentation.is_available,
      });
      if (presentationError) throw presentationError;
      copiedPresentations += 1;
    } catch (error) {
      console.error('[admin:product-duplicate-presentation]', error);
      failedPresentations += 1;
    }
  }

  return { product, copiedPresentations, failedPresentations };
}
