// Filtrado client-side del catálogo público. Puro: no muta el catálogo de
// entrada y mueve las referencias existentes (no clona productos).
import { minPresentationPrice } from './catalog.ts';
import type { Catalog, CatalogCategory, CatalogProduct } from './catalog.ts';
import type { Allergen, DietaryTag } from './types.ts';
import { normalizeSearchText } from './text.ts';

export interface CatalogFilters {
  query: string;
  dietary: DietaryTag[];
  excludeAllergens: Allergen[];
  priceMin: number | null;
  priceMax: number | null;
}

export interface CatalogFilterResult extends Catalog {
  productCount: number;
  active: boolean;
}

function countProducts(catalog: Catalog): number {
  let total = catalog.uncategorized.length;
  for (const entry of catalog.categories) total += entry.products.length;
  return total;
}

export function filterCatalog(catalog: Catalog, filters: CatalogFilters): CatalogFilterResult {
  const query = filters.query.trim();
  const nonPriceActive =
    query !== '' ||
    filters.dietary.length > 0 ||
    filters.excludeAllergens.length > 0;
  const active =
    nonPriceActive ||
    filters.priceMin !== null ||
    filters.priceMax !== null;

  if (!active) {
    return { ...catalog, productCount: countProducts(catalog), active: false };
  }

  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean);

  const matches = (catalogProduct: CatalogProduct): boolean => {
    if (
      !filters.dietary.every((tag) => catalogProduct.product.dietary_tags.includes(tag))
    ) {
      return false;
    }
    if (
      !filters.excludeAllergens.every(
        (allergen) => !catalogProduct.product.allergens.includes(allergen),
      )
    ) {
      return false;
    }
    if (filters.priceMin !== null || filters.priceMax !== null) {
      const price = minPresentationPrice(catalogProduct);
      if (!Number.isFinite(price)) return false;
      if (filters.priceMin !== null && price < filters.priceMin) return false;
      if (filters.priceMax !== null && price > filters.priceMax) return false;
    }
    if (tokens.length === 0) return true;
    const haystack = normalizeSearchText(
      `${catalogProduct.product.name} ${catalogProduct.category?.name ?? ''}`,
    );
    return tokens.every((token) => haystack.includes(token));
  };

  const categories: CatalogCategory[] = [];
  for (const entry of catalog.categories) {
    const products = entry.products.filter(matches);
    if (products.length > 0) categories.push({ ...entry, products });
  }
  const uncategorized = catalog.uncategorized.filter(matches);

  let productCount = uncategorized.length;
  for (const entry of categories) productCount += entry.products.length;

  // Las promociones participan solo en el filtro de precio: cualquier filtro
  // no-precio activo las oculta (su semántica sobre un bundle es ambigua).
  // Precio de referencia: promotion.price (lo que se paga), no la suma de partes.
  const promotions = nonPriceActive
    ? []
    : catalog.promotions.filter((entry) => {
        const price = Number(entry.promotion.price);
        if (filters.priceMin !== null && price < filters.priceMin) return false;
        if (filters.priceMax !== null && price > filters.priceMax) return false;
        return true;
      });

  return {
    categories,
    uncategorized,
    promotions,
    productCount,
    active: true,
  };
}
