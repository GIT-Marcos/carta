import type { Category, Product, Variant } from './types';

export type ProductStatusKind = 'published' | 'draft' | 'unavailable';

export interface ProductStatus {
  kind: ProductStatusKind;
  label: 'Publicado' | 'Borrador' | 'No disponible';
  visible: boolean;
  reasons: string[];
}

export function getProductStatus(
  product: Product,
  variants: Variant[],
  category: Category | null,
): ProductStatus {
  const activeVariants = variants.filter((variant) => variant.is_active);
  const categoryOk = product.category_id == null || category?.is_active === true;
  const visible = product.is_active && categoryOk && activeVariants.length > 0;

  if (!visible) {
    const reasons: string[] = [];
    if (!product.is_active) reasons.push('Producto inactivo');
    if (product.category_id != null && category == null) reasons.push('Categoría no encontrada');
    if (category != null && !category.is_active) {
      reasons.push(`Categoría "${category.name}" inactiva`);
    }
    if (variants.length === 0) reasons.push('Sin presentaciones');
    if (variants.length > 0 && activeVariants.length === 0) {
      reasons.push('Sin presentaciones activas');
    }
    return { kind: 'draft', label: 'Borrador', visible: false, reasons };
  }

  if (!product.is_available) {
    return {
      kind: 'unavailable',
      label: 'No disponible',
      visible: true,
      reasons: ['Producto no disponible'],
    };
  }

  if (activeVariants.every((variant) => !variant.is_available)) {
    return {
      kind: 'unavailable',
      label: 'No disponible',
      visible: true,
      reasons: ['Todas las presentaciones están no disponibles'],
    };
  }

  return { kind: 'published', label: 'Publicado', visible: true, reasons: [] };
}

export function hasActivePresentation(variants: Variant[]): boolean {
  return variants.some((variant) => variant.is_active);
}
