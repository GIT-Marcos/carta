import { isAvailableToday } from '@pedidos/core';
import { addItem } from './cart';
import { initCartDrawer, openCartDrawer } from './cart-drawer';
import { loadCatalog, resolveBusiness } from './catalog';
import { openProductDetail } from './product-detail';
import { renderCatalog } from './render-catalog';
import { setActiveBusiness } from './session';
import { applyPalette, renderShell } from './shell';
import { clearStatus, setStatus } from './status';

export async function bootstrapStorefront(): Promise<void> {
  const slug = import.meta.env.PUBLIC_BUSINESS_SLUG;
  if (!slug) {
    setStatus('Falta configurar PUBLIC_BUSINESS_SLUG en el build.');
    return;
  }

  const catalogEl = document.getElementById('catalog');
  if (!catalogEl) return;

  initCartDrawer();

  try {
    setStatus('Cargando catálogo…');
    const business = await resolveBusiness(slug);
    if (!business) {
      setStatus(`No se encontró el negocio "${slug}".`);
      return;
    }
    setActiveBusiness(business);
    applyPalette(business);
    renderShell(business);

    const catalog = await loadCatalog(business.id);
    clearStatus();
    renderCatalog(
      catalogEl,
      catalog,
      (catalogProduct) =>
        openProductDetail(catalogProduct, (selection) => {
          const variantPart = selection.variant.size
            ? `${selection.variant.name} (${selection.variant.size})`
            : selection.variant.name;
          addItem({
            kind: 'variant',
            variantId: selection.variant.id,
            label: `${selection.productName} ${variantPart}`,
            unit: selection.variant.unit,
            price: Number(selection.variant.price),
            quantity: selection.quantity,
          });
          openCartDrawer();
        }),
      (catalogPromotion) => {
        const { promotion } = catalogPromotion;
        if (!promotion.is_available || !isAvailableToday(promotion.days)) return;
        addItem({
          kind: 'promotion',
          promotionId: promotion.id,
          label: promotion.name,
          price: Number(promotion.price),
          quantity: 1,
        });
        openCartDrawer();
      },
    );
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Error inesperado.');
  }
}
