import { formatError } from './errors';

export type CatalogErrorContext =
  | 'product-save'
  | 'presentation-save'
  | 'product-delete'
  | 'presentation-delete';

export function formatCatalogError(error: unknown, context: CatalogErrorContext): string {
  if (error && typeof error === 'object') {
    const { code, message } = error as { code?: unknown; message?: unknown };
    const text = typeof message === 'string' ? message : '';

    if (code === '23505' && text.includes('products_business_name_key')) {
      return 'Ya existe un producto con ese nombre.';
    }
    if (code === '23505' && text.includes('variants_business_product_name_key')) {
      return 'Ya existe una presentación con ese nombre en este producto.';
    }
    if (code === '23503' && text.includes('promotion_items_variant_fk')) {
      return context === 'product-delete'
        ? 'No se puede borrar el producto: una de sus presentaciones está incluida en una promoción. Quitala de la promoción y volvé a intentar.'
        : 'No se puede borrar la presentación: está incluida en una promoción. Quitala de la promoción y volvé a intentar.';
    }
    if (
      code === '23514' &&
      (text.includes('products_state_check') || text.includes('variants_state_check'))
    ) {
      return 'Un producto o presentación inactiva no puede marcarse como disponible.';
    }
  }

  return formatError(error);
}
