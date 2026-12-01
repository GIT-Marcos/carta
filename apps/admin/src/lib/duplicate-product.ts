import { supabase } from './supabase';
import { listPresentations } from './presentations';
import type { Option, OptionGroup, Product } from './types';

const PRODUCT_SELECT =
  'id, business_id, category_id, name, description, image_path, dietary_tags, allergens, sort_order, is_active, is_available, is_recommended';
const OPTION_GROUP_SELECT =
  'id, business_id, product_id, name, min_select, max_select, sort_order, is_active';
const OPTION_SELECT =
  'id, business_id, option_group_id, name, price_delta, is_default, sort_order, is_active';

export interface DuplicateProductResult {
  product: Product;
  copiedPresentations: number;
  failedPresentations: number;
  sourceGroups: number;
  copiedGroups: number;
  groupsFailed: boolean;
  copiedOptions: number;
  optionsFailed: boolean;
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
      is_recommended: source.is_recommended,
      is_active: false,
      is_available: false,
    })
    .select(PRODUCT_SELECT)
    .single();
  if (error) throw error;
  const product = data as Product;

  const result: DuplicateProductResult = {
    product,
    copiedPresentations: 0,
    failedPresentations: 0,
    sourceGroups: 0,
    copiedGroups: 0,
    groupsFailed: false,
    copiedOptions: 0,
    optionsFailed: false,
  };

  const { data: groupRows, error: groupsReadError } = await supabase
    .from('option_groups')
    .select(OPTION_GROUP_SELECT)
    .eq('product_id', source.id)
    .order('sort_order')
    .order('name');
  if (groupsReadError) throw groupsReadError;
  const sourceGroups = (groupRows ?? []) as OptionGroup[];
  result.sourceGroups = sourceGroups.length;

  let newGroupIdsBySource = new Map<number, number>();
  if (sourceGroups.length > 0) {
    const { data: newGroupRows, error: insertGroupsError } = await supabase
      .from('option_groups')
      .insert(
        sourceGroups.map((group) => ({
          business_id: businessId,
          product_id: product.id,
          name: group.name,
          min_select: group.min_select,
          max_select: group.max_select,
          is_active: group.is_active,
        })),
      )
      .select('id');
    if (insertGroupsError) {
      console.error('[admin:product-duplicate-groups]', insertGroupsError);
      result.groupsFailed = true;
    } else if (newGroupRows && newGroupRows.length === sourceGroups.length) {
      newGroupIdsBySource = new Map(
        sourceGroups.map((group, index) => {
          const id = (newGroupRows[index] as { id: number }).id;
          return [group.id, id] as const;
        }),
      );
      result.copiedGroups = sourceGroups.length;
    } else {
      console.error(
        '[admin:product-duplicate-groups]',
        new Error(`insert de grupos devolvió ${newGroupRows?.length ?? 0} filas para ${sourceGroups.length} grupos`),
      );
      result.groupsFailed = true;
    }
  }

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
      result.copiedPresentations += 1;
    } catch (error) {
      console.error('[admin:product-duplicate-presentation]', error);
      result.failedPresentations += 1;
    }
  }

  if (sourceGroups.length > 0 && !result.groupsFailed) {
    const { data: optionRows, error: optionsReadError } = await supabase
      .from('options')
      .select(OPTION_SELECT)
      .in(
        'option_group_id',
        sourceGroups.map((group) => group.id),
      )
      .order('sort_order')
      .order('name');
    if (optionsReadError) {
      console.error('[admin:product-duplicate-options]', optionsReadError);
      result.optionsFailed = true;
    } else {
      const sourceOptions = (optionRows ?? []) as Option[];
      if (sourceOptions.length > 0) {
        const payload = sourceOptions.map((option) => ({
          business_id: businessId,
          option_group_id: newGroupIdsBySource.get(option.option_group_id),
          name: option.name,
          price_delta: option.price_delta,
          is_default: option.is_default,
          is_active: option.is_active,
        }));
        const { error: insertOptionsError } = await supabase.from('options').insert(payload);
        if (insertOptionsError) {
          console.error('[admin:product-duplicate-options]', insertOptionsError);
          result.optionsFailed = true;
        } else {
          result.copiedOptions = sourceOptions.length;
        }
      }
    }
  }

  return result;
}
