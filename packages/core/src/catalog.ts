// Extracción temprana a core (1 consumidor) por decisión de Etapa 1.
// Capa de datos del catálogo público; recibe el SupabaseClient inyectado
// (core no conoce el entorno ni las variables PUBLIC_*).
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Business,
  Category,
  Product,
  Variant,
  Promotion,
  PromotionItem,
} from './types';

export interface CatalogProduct {
  product: Product;
  variants: Variant[];
}

export interface CatalogCategory {
  category: Category;
  products: CatalogProduct[];
}

export interface CatalogPromotion {
  promotion: Promotion;
  items: PromotionItem[];
}

export interface Catalog {
  categories: CatalogCategory[];
  uncategorized: CatalogProduct[];
  promotions: CatalogPromotion[];
}

export async function resolveBusiness(
  supabase: SupabaseClient,
  slug: string,
): Promise<Business | null> {
  const { data, error } = await supabase
    .from('businesses')
    .select('id, name, slug, whatsapp, instagram, logo_path')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  return (data as Business | null) ?? null;
}

export async function loadCatalog(
  supabase: SupabaseClient,
  businessId: number,
): Promise<Catalog> {
  const [categoriesRes, productsRes, variantsRes, promotionsRes, itemsRes] = await Promise.all([
    supabase
      .from('categories')
      .select('id, business_id, name, description, priority, is_active, is_available')
      .eq('business_id', businessId)
      .order('priority')
      .order('name'),
    supabase
      .from('products')
      .select('id, business_id, category_id, name, description, image_path, is_active, is_available')
      .eq('business_id', businessId)
      .order('name'),
    supabase
      .from('variants')
      .select('id, business_id, product_id, name, size, image_path, unit, price, is_active, is_available')
      .eq('business_id', businessId)
      .order('name'),
    supabase
      .from('promotions')
      .select('id, business_id, name, description, days, price, is_active, is_available')
      .eq('business_id', businessId)
      .order('name'),
    supabase
      .from('promotion_items')
      .select('promotion_id, variant_id, quantity, business_id')
      .eq('business_id', businessId),
  ]);

  for (const res of [categoriesRes, productsRes, variantsRes, promotionsRes, itemsRes]) {
    if (res.error) throw res.error;
  }

  const categories = (categoriesRes.data ?? []) as Category[];
  const products = (productsRes.data ?? []) as Product[];
  const variants = (variantsRes.data ?? []) as Variant[];
  const promotions = (promotionsRes.data ?? []) as Promotion[];
  const items = (itemsRes.data ?? []) as PromotionItem[];

  const variantsByProduct = new Map<number, Variant[]>();
  for (const variant of variants) {
    const list = variantsByProduct.get(variant.product_id) ?? [];
    list.push(variant);
    variantsByProduct.set(variant.product_id, list);
  }

  const productsByCategory = new Map<number, CatalogProduct[]>();
  const uncategorized: CatalogProduct[] = [];
  for (const product of products) {
    const ownVariants = variantsByProduct.get(product.id) ?? [];
    if (ownVariants.length === 0) continue;
    const catalogProduct: CatalogProduct = { product, variants: ownVariants };
    if (product.category_id == null) {
      uncategorized.push(catalogProduct);
    } else {
      const list = productsByCategory.get(product.category_id) ?? [];
      list.push(catalogProduct);
      productsByCategory.set(product.category_id, list);
    }
  }

  const catalogCategories: CatalogCategory[] = [];
  for (const category of categories) {
    const ownProducts = productsByCategory.get(category.id) ?? [];
    if (ownProducts.length > 0) {
      catalogCategories.push({ category, products: ownProducts });
    }
  }

  const itemsByPromotion = new Map<number, PromotionItem[]>();
  for (const item of items) {
    const list = itemsByPromotion.get(item.promotion_id) ?? [];
    list.push(item);
    itemsByPromotion.set(item.promotion_id, list);
  }
  const catalogPromotions: CatalogPromotion[] = promotions
    .map((promotion) => ({ promotion, items: itemsByPromotion.get(promotion.id) ?? [] }))
    .filter((entry) => entry.items.length > 0);

  return { categories: catalogCategories, uncategorized, promotions: catalogPromotions };
}
