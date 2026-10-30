import type { Category, Product, Presentation } from './types';

export type ProductStatusKind = 'published' | 'draft' | 'unavailable';

export interface ProductStatus {
  kind: ProductStatusKind;
  label: 'Publicado' | 'Borrador' | 'No disponible';
  visible: boolean;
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
    const reasons: string[] = [];
    if (!product.is_active) reasons.push('Producto inactivo');
    if (category != null && !category.is_active) {
      reasons.push(`Categoría "${category.name}" inactiva`);
    }
    if (activePresentations.length === 0) reasons.push('Sin presentaciones activas');
    return { kind: 'draft', label: 'Borrador', visible: false, reasons, warnings: [] };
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
      visible: true,
      reasons,
      warnings,
    };
  }

  return { kind: 'published', label: 'Publicado', visible: true, reasons: [], warnings };
}

export function hasActivePresentation(presentations: Presentation[]): boolean {
  return presentations.some((presentation) => presentation.is_active);
}
