import { normalizeSearchText } from '@carta/core';
import type { ProductStatusKind } from './product-status';

export type CategoryFilter = 'all' | 'none' | number;
export type StatusFilter = 'all' | ProductStatusKind;

export interface ProductFilters {
  query: string;
  category: CategoryFilter;
  status: StatusFilter;
}

export interface FilterableProduct {
  name: string;
  categoryId: number | null;
  categoryName: string | null;
  statusKind: ProductStatusKind;
}

export function createEmptyFilters(): ProductFilters {
  return { query: '', category: 'all', status: 'all' };
}

/** Parseo del value del select de categoría: 'all' | 'none' | id numérico. */
export function readCategoryFilter(value: string): CategoryFilter {
  if (value === 'all' || value === 'none') return value;
  const id = Number(value);
  return Number.isNaN(id) ? 'all' : id;
}

export function hasActiveFilters(filters: ProductFilters): boolean {
  return filters.query.trim() !== '' || filters.category !== 'all' || filters.status !== 'all';
}

// Filtro pendiente armado desde otra vista (Categorías → Productos):
// requestCategoryFilter lo siembra; mountProducts lo consume y lo limpia.
let pendingCategoryFilter: number | null = null;

export function requestCategoryFilter(categoryId: number): void {
  pendingCategoryFilter = categoryId;
}

export function consumeCategoryFilter(): number | null {
  const value = pendingCategoryFilter;
  pendingCategoryFilter = null;
  return value;
}

export function filterProducts<T extends FilterableProduct>(
  items: readonly T[],
  filters: ProductFilters,
): T[] {
  const query = normalizeSearchText(filters.query.trim());

  return items.filter((item) => {
    if (filters.category === 'none' && item.categoryId != null) return false;
    if (typeof filters.category === 'number' && item.categoryId !== filters.category) return false;
    if (filters.status !== 'all' && item.statusKind !== filters.status) return false;
    if (query === '') return true;

    const categoryText = item.categoryName ?? (item.categoryId == null ? 'Sin categoría' : '');
    return (
      normalizeSearchText(item.name).includes(query) ||
      normalizeSearchText(categoryText).includes(query)
    );
  });
}
