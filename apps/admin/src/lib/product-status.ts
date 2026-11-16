import type { Category, Product, Presentation } from './types';

export type ProductStatusKind = 'published' | 'unavailable' | 'hidden' | 'draft';

export interface ProductStatus {
  kind: ProductStatusKind;
  label: 'Disponible' | 'No disponible' | 'Oculto' | 'Borrador';
  reasons: string[];
  warnings: string[];
}

export function getProductStatus(
  product: Product,
  presentations: Presentation[],
  category: Category | null,
): ProductStatus {
  const activePresentations = presentations.filter((presentation) => presentation.is_active);
  const unavailablePresentations = activePresentations.filter(
    (presentation) => !presentation.is_available,
  );
  const categoryActive = product.category_id == null || category?.is_active === true;
  const visible = product.is_active && categoryActive && activePresentations.length > 0;

  if (!visible) {
    if (!product.is_active || (category != null && !category.is_active)) {
      const reasons: string[] = [];
      if (!product.is_active) reasons.push('Producto inactivo');
      if (category != null && !category.is_active) {
        reasons.push(`Categoría "${category.name}" inactiva`);
      }
      if (activePresentations.length === 0) reasons.push('Sin presentaciones activas');
      return { kind: 'hidden', label: 'Oculto', reasons, warnings: [] };
    }
    // Producto activo con categoría activa y 0 presentaciones activas: Borrador
    // con la frase pedagógica del brief (§4), verbatim.
    return {
      kind: 'draft',
      label: 'Borrador',
      reasons: ['Un borrador es un producto sin presentaciones'],
      warnings: [],
    };
  }

  const warnings: string[] =
    unavailablePresentations.length > 0 &&
    unavailablePresentations.length < activePresentations.length
      ? [
          `Disponibilidad parcial: ${unavailablePresentations.length} de ${activePresentations.length} presentaciones activas no disponibles`,
        ]
      : [];

  const reasons: string[] = [];
  if (!product.is_available) reasons.push('Producto no disponible');
  if (category != null && category.is_active && !category.is_available) {
    reasons.push(`Categoría "${category.name}" no disponible`);
  }
  if (unavailablePresentations.length === activePresentations.length) {
    reasons.push('Todas las presentaciones están no disponibles');
  }

  if (reasons.length > 0) {
    return {
      kind: 'unavailable',
      label: 'No disponible',
      reasons,
      warnings,
    };
  }

  return { kind: 'published', label: 'Disponible', reasons: [], warnings };
}

export function hasActivePresentation(presentations: Presentation[]): boolean {
  return presentations.some((presentation) => presentation.is_active);
}

/** La categoría neutraliza la disponibilidad del producto cuando existe y
    está inactiva o no disponible (brief §4-B). Devuelve el title del control
    deshabilitado, o null si "Marcar disponible" tiene efecto. 2 consumidores:
    menú de fila (products) y editor (product-editor) — helper local, no en
    @carta/core (sin consumidor cross-app hoy). */
export function availabilityBlockerTitle(category: Category | null): string | null {
  if (category == null) return null;
  if (!category.is_active) {
    return `Disponible cuando la categoría "${category.name}" esté activa.`;
  }
  if (!category.is_available) {
    return `Disponible cuando la categoría "${category.name}" esté disponible.`;
  }
  return null;
}
