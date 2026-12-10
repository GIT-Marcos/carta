// Extracción temprana a core (1 consumidor) por decisión de Etapa 1.
// Capa de datos del catálogo público; recibe el SupabaseClient inyectado
// (core no conoce el entorno ni las variables PUBLIC_*).
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Business,
  BusinessHour,
  Category,
  Option,
  OptionGroup,
  Product,
  Presentation,
  Promotion,
  PromotionItem,
} from './types.ts';
import { isAvailableToday } from './days.ts';

export interface CatalogOptionGroup {
  group: OptionGroup;
  options: Option[];
}

export interface CatalogProduct {
  product: Product;
  category: Category | null;
  presentations: Presentation[];
  optionGroups: CatalogOptionGroup[];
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

export function minPresentationPrice(catalogProduct: CatalogProduct): number {
  return Math.min(...catalogProduct.presentations.map((p) => Number(p.price)));
}

export async function resolveBusiness(
  supabase: SupabaseClient,
  slug: string,
): Promise<Business | null> {
  const { data, error } = await supabase
    .from('businesses')
    .select('id, name, slug, whatsapp, instagram, logo_path, address, locality, delivery_fee, delivery_fee_enabled')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  return (data as Business | null) ?? null;
}

export async function loadCatalog(
  supabase: SupabaseClient,
  businessId: number,
): Promise<Catalog> {
  const [
    categoriesRes,
    productsRes,
    presentationsRes,
    promotionsRes,
    itemsRes,
    groupsRes,
    optionsRes,
  ] = await Promise.all([
    supabase
      .from('categories')
      .select('id, business_id, name, description, sort_order, is_active, is_available')
      .eq('business_id', businessId)
      .order('sort_order')
      .order('name'),
    supabase
      .from('products')
      .select(
        'id, business_id, category_id, name, description, image_path, dietary_tags, allergens, sort_order, is_active, is_available, is_recommended',
      )
      .eq('business_id', businessId)
      .order('sort_order')
      .order('name'),
    supabase
      .from('presentations')
      .select('id, business_id, product_id, name, price, is_active, is_available')
      .eq('business_id', businessId)
      .order('id'),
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
      .from('option_groups')
      .select('id, business_id, product_id, name, min_select, max_select, sort_order, is_active')
      .eq('business_id', businessId)
      .order('sort_order'),
    supabase
      .from('options')
      .select('id, business_id, option_group_id, name, price_delta, is_default, sort_order, is_active')
      .eq('business_id', businessId)
      .order('sort_order'),
  ]);

  for (const res of [categoriesRes, productsRes, presentationsRes, promotionsRes, itemsRes, groupsRes, optionsRes]) {
    if (res.error) throw res.error;
  }

  const categories = (categoriesRes.data ?? []) as Category[];
  const products = (productsRes.data ?? []) as Product[];
  const presentations = (presentationsRes.data ?? []) as Presentation[];
  const promotions = (promotionsRes.data ?? []) as Promotion[];
  const items = (itemsRes.data ?? []) as PromotionItem[];
  const groups = (groupsRes.data ?? []) as OptionGroup[];
  const options = (optionsRes.data ?? []) as Option[];

  const categoryById = new Map<number, Category>();
  for (const category of categories) categoryById.set(category.id, category);

  const optionsByGroup = new Map<number, Option[]>();
  for (const option of options) {
    const list = optionsByGroup.get(option.option_group_id) ?? [];
    list.push(option);
    optionsByGroup.set(option.option_group_id, list);
  }

  const groupsByProduct = new Map<number, CatalogOptionGroup[]>();
  for (const group of groups) {
    const groupOptions = optionsByGroup.get(group.id) ?? [];
    if (groupOptions.length === 0) continue;
    const list = groupsByProduct.get(group.product_id) ?? [];
    list.push({ group, options: groupOptions });
    groupsByProduct.set(group.product_id, list);
  }

  const presentationsByProduct = new Map<number, Presentation[]>();
  for (const presentation of presentations) {
    if (!presentation.is_active) continue;
    const list = presentationsByProduct.get(presentation.product_id) ?? [];
    list.push(presentation);
    presentationsByProduct.set(presentation.product_id, list);
  }

  const productsByCategory = new Map<number, CatalogProduct[]>();
  const uncategorized: CatalogProduct[] = [];
  for (const product of products) {
    const ownPresentations = presentationsByProduct.get(product.id) ?? [];
    if (ownPresentations.length === 0) continue;
    const catalogProduct: CatalogProduct = {
      product,
      category: product.category_id == null ? null : categoryById.get(product.category_id) ?? null,
      presentations: ownPresentations,
      optionGroups: groupsByProduct.get(product.id) ?? [],
    };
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

export interface CatalogIndex {
  products: Map<number, CatalogProduct>;
  presentations: Map<number, Presentation>;
  options: Map<number, Option>;
}

export interface PromotionEvaluation {
  isSellable: boolean;
  referencePrice: number;
  unavailableComponents: string[];
  hiddenComponent: boolean;
  hiddenComponentReasons: string[];
}

export type PromotionReferenceItem = Pick<PromotionItem, 'presentation_id' | 'quantity'>;

export function indexCatalog(catalog: Catalog): CatalogIndex {
  const index: CatalogIndex = {
    products: new Map(),
    presentations: new Map(),
    options: new Map(),
  };
  for (const entry of [
    ...catalog.categories.flatMap((category) => category.products),
    ...catalog.uncategorized,
  ]) {
    index.products.set(entry.product.id, entry);
    for (const presentation of entry.presentations) index.presentations.set(presentation.id, presentation);
    for (const optionGroup of entry.optionGroups) {
      for (const option of optionGroup.options) index.options.set(option.id, option);
    }
  }
  return index;
}

// Precio de referencia: Σ quantity × presentation.price. Alimenta el panel
// («Suma de partes») y el sitio («Antes/Ahora»).
export function promotionReferencePrice(
  items: readonly PromotionReferenceItem[],
  priceOf: (presentationId: number) => number | undefined,
): number {
  let total = 0;
  for (const item of items) {
    const price = priceOf(item.presentation_id);
    if (price === undefined || !Number.isFinite(price)) continue;
    total += item.quantity * price;
  }
  return total;
}

export function isCategoryUnavailable(catalogProduct: CatalogProduct): boolean {
  return (
    catalogProduct.category !== null &&
    catalogProduct.category.is_active &&
    !catalogProduct.category.is_available
  );
}

export function evaluatePromotion(
  entry: CatalogPromotion,
  index: CatalogIndex,
  date: Date = new Date(),
): PromotionEvaluation {
  const { promotion, items } = entry;
  const visibleItems: PromotionReferenceItem[] = [];
  const unavailableComponents: string[] = [];
  const unavailableCategories = new Set<string>();
  let hiddenComponent = false;
  const hiddenComponentReasons: string[] = [];
  const hiddenProducts = new Set<number>();
  const hiddenCategories = new Set<number>();

  for (const item of items) {
    const presentation = index.presentations.get(item.presentation_id);
    const catalogProduct = presentation ? index.products.get(presentation.product_id) : undefined;
    if (!presentation || !catalogProduct) {
      hiddenComponent = true;
      continue;
    }
    if (!catalogProduct.product.is_active) {
      hiddenComponent = true;
      if (!hiddenProducts.has(catalogProduct.product.id)) {
        hiddenProducts.add(catalogProduct.product.id);
        hiddenComponentReasons.push(`Producto "${catalogProduct.product.name}" oculto`);
      }
      continue;
    }
    if (catalogProduct.product.category_id != null) {
      const category = catalogProduct.category;
      if (!category || !category.is_active) {
        hiddenComponent = true;
        if (category && !hiddenCategories.has(category.id)) {
          hiddenCategories.add(category.id);
          hiddenComponentReasons.push(`Categoría "${category.name}" oculta`);
        }
        continue;
      }
      if (!category.is_available && !unavailableCategories.has(category.name)) {
        unavailableCategories.add(category.name);
        unavailableComponents.push(`Categoría "${category.name}" no disponible`);
      }
    }
    if (!presentation.is_active) {
      hiddenComponent = true;
      hiddenComponentReasons.push(`Presentación "${presentation.name}" oculta`);
      continue;
    }
    visibleItems.push(item);
    if (!presentation.is_available || !catalogProduct.product.is_available) {
      unavailableComponents.push(`${catalogProduct.product.name} — ${presentation.name}`);
    }
  }

  const referencePrice = promotionReferencePrice(visibleItems, (presentationId) => {
    const presentation = index.presentations.get(presentationId);
    return presentation ? Number(presentation.price) : undefined;
  });

  const isSellable =
    promotion.is_active &&
    promotion.is_available &&
    isAvailableToday(promotion.days, date) &&
    items.length > 0 &&
    !hiddenComponent &&
    unavailableComponents.length === 0;

  return { isSellable, referencePrice, unavailableComponents, hiddenComponent, hiddenComponentReasons };
}

export type PromotionStatusKind = 'published' | 'unavailable' | 'hidden' | 'draft';

export interface PromotionStatus {
  kind: PromotionStatusKind;
  label: 'Disponible' | 'No disponible' | 'Oculto' | 'Borrador';
  visible: boolean;
  reasons: string[];
}

export function getPromotionStatus(
  entry: CatalogPromotion,
  index: CatalogIndex,
  date: Date = new Date(),
): PromotionStatus {
  const { promotion, items } = entry;
  const evaluation = evaluatePromotion(entry, index, date);

  // Borrador: 0 ítems, activa o no (frase pedagógica del brief, verbatim).
  if (items.length === 0) {
    return {
      kind: 'draft',
      label: 'Borrador',
      visible: false,
      reasons: ['Un borrador es una promoción sin ítems'],
    };
  }

  // Estado oculto: desactivada o con componentes ocultos.
  if (!promotion.is_active || evaluation.hiddenComponent) {
    const reasons: string[] = [];
    if (!promotion.is_active) reasons.push('Promoción inactiva');
    if (evaluation.hiddenComponent) {
      reasons.push(
        ...(evaluation.hiddenComponentReasons.length > 0
          ? evaluation.hiddenComponentReasons
          : ['Componentes ocultos']),
      );
    }
    return { kind: 'hidden', label: 'Oculto', visible: false, reasons };
  }

  if (!evaluation.isSellable) {
    const reasons: string[] = [];
    if (!promotion.is_available) reasons.push('Promoción no disponible');
    reasons.push(...evaluation.unavailableComponents);
    if (!isAvailableToday(promotion.days, date)) reasons.push('No disponible hoy');
    return { kind: 'unavailable', label: 'No disponible', visible: true, reasons };
  }

  return { kind: 'published', label: 'Disponible', visible: true, reasons: [] };
}

export async function loadBusinessHours(
  supabase: SupabaseClient,
  businessId: number,
): Promise<BusinessHour[]> {
  const { data, error } = await supabase
    .from('business_hours')
    .select('business_id, day_of_week, opens_at, closes_at')
    .eq('business_id', businessId)
    .order('day_of_week')
    .order('opens_at');
  if (error) throw error;
  return (data ?? []) as BusinessHour[];
}
