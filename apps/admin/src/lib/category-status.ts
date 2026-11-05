import type { Category } from './types';

export type CategoryStatusKind = 'published' | 'draft' | 'unavailable';

export interface CategoryStatus {
  kind: CategoryStatusKind;
  label: 'Visible' | 'No disponible' | 'Oculta';
  reasons: string[];
}

export function getCategoryStatus(category: Category): CategoryStatus {
  if (!category.is_active) {
    return {
      kind: 'draft',
      label: 'Oculta',
      reasons: ['Categoría inactiva'],
    };
  }

  if (!category.is_available) {
    return {
      kind: 'unavailable',
      label: 'No disponible',
      reasons: ['Categoría activa no disponible'],
    };
  }

  return { kind: 'published', label: 'Visible', reasons: [] };
}
