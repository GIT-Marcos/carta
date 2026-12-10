// Etiquetas predefinidas de producto. Deben coincidir con los CHECK de la
// tabla products (supabase/migrations/20260925173317_init.sql).
import type { Allergen, DietaryTag } from './types.ts';

export interface TagOption<T extends string> {
  value: T;
  label: string;
}

export const DIETARY_TAGS: TagOption<DietaryTag>[] = [
  { value: 'vegetariano', label: 'Vegetariano' },
  { value: 'vegano', label: 'Vegano' },
  { value: 'sin_tacc', label: 'Sin TACC' },
  { value: 'sin_lactosa', label: 'Sin lactosa' },
  { value: 'sin_azucar', label: 'Sin azúcar' },
  { value: 'picante', label: 'Picante' },
  { value: 'keto', label: 'Keto' },
  { value: 'sin_cerdo', label: 'Sin cerdo' },
];

export const ALLERGENS: TagOption<Allergen>[] = [
  { value: 'gluten', label: 'Gluten' },
  { value: 'lacteos', label: 'Lácteos' },
  { value: 'huevo', label: 'Huevo' },
  { value: 'soja', label: 'Soja' },
  { value: 'mani', label: 'Maní' },
  { value: 'frutos_secos', label: 'Frutos secos' },
  { value: 'pescado', label: 'Pescado' },
  { value: 'mariscos', label: 'Mariscos' },
  { value: 'mostaza', label: 'Mostaza' },
  { value: 'sesamo', label: 'Sésamo' },
  { value: 'apio', label: 'Apio' },
  { value: 'sulfitos', label: 'Sulfitos' },
];

export function dietaryTagLabel(value: DietaryTag): string {
  return DIETARY_TAGS.find((tag) => tag.value === value)?.label ?? value;
}

export function allergenLabel(value: Allergen): string {
  return ALLERGENS.find((allergen) => allergen.value === value)?.label ?? value;
}
