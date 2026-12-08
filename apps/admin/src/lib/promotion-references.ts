import { getPromotionStatus } from '@carta/core';
import type { CatalogIndex, CatalogProduct, CatalogPromotion } from '@carta/core';
import { supabase } from './supabase';
import type { Category, Presentation, Product, Promotion, PromotionItem } from './types';

export interface PromotionData {
  entries: CatalogPromotion[];
  index: CatalogIndex;
}

export async function loadPromotionData(businessId: number): Promise<PromotionData> {
  const [promotionsRes, itemsRes, categoriesRes, productsRes, presentationsRes] = await Promise.all([
    supabase
      .from('promotions')
      .select('id, business_id, name, description, days, price, is_active, is_available')
      .eq('business_id', businessId)
      .order('name'),
    supabase
      .from('promotion_items')
      .select('promotion_id, presentation_id, quantity, business_id')
      .eq('business_id', businessId),
    supabase
      .from('categories')
      .select('id, business_id, name, description, sort_order, is_active, is_available')
      .eq('business_id', businessId),
    supabase
      .from('products')
      .select(
        'id, business_id, category_id, name, description, image_path, dietary_tags, allergens, sort_order, is_active, is_available, is_recommended',
      )
      .eq('business_id', businessId),
    supabase
      .from('presentations')
      .select('id, business_id, product_id, name, price, is_active, is_available')
      .eq('business_id', businessId)
      .order('id'),
  ]);
  for (const res of [promotionsRes, itemsRes, categoriesRes, productsRes, presentationsRes]) {
    if (res.error) throw res.error;
  }

  const promotions = (promotionsRes.data ?? []) as Promotion[];
  const items = (itemsRes.data ?? []) as PromotionItem[];
  const categories = (categoriesRes.data ?? []) as Category[];
  const products = (productsRes.data ?? []) as Product[];
  const presentations = (presentationsRes.data ?? []) as Presentation[];

  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const presentationsByProduct = new Map<number, Presentation[]>();
  for (const presentation of presentations) {
    const list = presentationsByProduct.get(presentation.product_id) ?? [];
    list.push(presentation);
    presentationsByProduct.set(presentation.product_id, list);
  }

  const index: CatalogIndex = {
    products: new Map(),
    presentations: new Map(),
    options: new Map(),
  };
  for (const product of products) {
    const ownPresentations = presentationsByProduct.get(product.id) ?? [];
    const catalogProduct: CatalogProduct = {
      product,
      category: product.category_id == null ? null : categoryById.get(product.category_id) ?? null,
      presentations: ownPresentations,
      optionGroups: [],
    };
    index.products.set(product.id, catalogProduct);
    for (const presentation of ownPresentations) {
      index.presentations.set(presentation.id, presentation);
    }
  }

  const itemsByPromotion = new Map<number, PromotionItem[]>();
  for (const item of items) {
    const list = itemsByPromotion.get(item.promotion_id) ?? [];
    list.push(item);
    itemsByPromotion.set(item.promotion_id, list);
  }

  const entries: CatalogPromotion[] = promotions.map((promotion) => ({
    promotion,
    items: itemsByPromotion.get(promotion.id) ?? [],
  }));

  return { entries, index };
}

export type PromotionReferenceTarget =
  | { kind: 'product'; id: number }
  | { kind: 'category'; id: number }
  | { kind: 'presentation'; id: number };

function collectTargetPresentationIds(
  target: PromotionReferenceTarget,
  index: CatalogIndex,
): Set<number> {
  const ids = new Set<number>();
  if (target.kind === 'presentation') {
    ids.add(target.id);
    return ids;
  }
  for (const catalogProduct of index.products.values()) {
    if (target.kind === 'product' && catalogProduct.product.id !== target.id) continue;
    if (target.kind === 'category' && catalogProduct.product.category_id !== target.id) continue;
    for (const presentation of catalogProduct.presentations) {
      ids.add(presentation.id);
    }
  }
  return ids;
}

export async function findPublicPromotionsFor(
  businessId: number,
  target: PromotionReferenceTarget,
): Promise<string[]> {
  const { entries, index } = await loadPromotionData(businessId);
  const targetPresentationIds = collectTargetPresentationIds(target, index);
  return entries
    .filter(
      (entry) =>
        entry.items.some((item) => targetPresentationIds.has(item.presentation_id)) &&
        getPromotionStatus(entry, index).visible,
    )
    .map((entry) => entry.promotion.name);
}

export async function findAllPromotionsFor(
  businessId: number,
  target: PromotionReferenceTarget,
): Promise<string[]> {
  const { entries, index } = await loadPromotionData(businessId);
  const ids = collectTargetPresentationIds(target, index);
  return entries
    .filter((entry) => entry.items.some((item) => ids.has(item.presentation_id)))
    .map((entry) => entry.promotion.name);
}

export function promotionsList(names: readonly string[]): string {
  const shown = names.slice(0, 3).map((name) => `"${name}"`).join(', ');
  const rest = names.length - 3;
  return rest > 0 ? `${shown} y ${rest} más` : shown;
}

export function promotionsWarning(names: readonly string[]): string {
  if (names.length === 0) return '';
  const list = promotionsList(names);
  return names.length === 1
    ? `La promoción ${list} dejará de publicarse.`
    : `Las promociones ${list} dejarán de publicarse.`;
}
