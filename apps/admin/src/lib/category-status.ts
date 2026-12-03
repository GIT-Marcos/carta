import type { Category } from './types';

export type CategoryStatusKind = 'published' | 'unavailable' | 'hidden';

export interface CategoryStatus {
  kind: CategoryStatusKind;
  label: 'Disponible' | 'No disponible' | 'Oculta';
  reasons: string[];
}

export function getCategoryStatus(category: Category): CategoryStatus {
  if (!category.is_active) {
    return { kind: 'hidden', label: 'Oculta', reasons: [] };
  }

  if (!category.is_available) {
    return {
      kind: 'unavailable',
      label: 'No disponible',
      reasons: [],
    };
  }

  return { kind: 'published', label: 'Disponible', reasons: [] };
}
