import {
  addItem,
  buildWhatsAppMessage,
  clearCart,
  countOf,
  getItems,
  isAvailableToday,
  loadCatalog,
  removeItem,
  resolveBusiness,
  resolveCart,
  setItems,
  setQuantity,
  storagePublicUrl,
  subscribe,
  totalOf,
  whatsappLinesOf,
  whatsappUrl,
} from '@pedidos/core';
import type { Business, Catalog, CatalogProduct, CatalogPromotion } from '@pedidos/core';
import {
  clearStatus,
  openProductDetail,
  renderCartDrawer,
  renderCatalog,
  renderShell,
  setCartCount,
  setStatus,
} from '@pedidos/ui';
import type { RenderOptions } from '@pedidos/ui';
import { site } from '@/data/site';
import { supabase } from './supabase';

const IMAGE_BUCKET = 'product-images';

const imageUrl = (path: string | null): string | null =>
  path ? storagePublicUrl(import.meta.env.PUBLIC_SUPABASE_URL, IMAGE_BUCKET, path) : null;

let currentCatalog: Catalog | null = null;
let currentBusiness: Business | null = null;

function getDrawer(): HTMLElement | null {
  return document.getElementById('cart-drawer');
}

function openDrawer(): void {
  const drawer = getDrawer();
  if (drawer) drawer.hidden = false;
}

function renderDrawer(): void {
  const drawer = getDrawer();
  if (!drawer || !currentCatalog) return;

  const { lines, dropped } = resolveCart(currentCatalog, getItems());
  let notice: string | null = null;
  if (dropped.length > 0) {
    setItems(
      lines.map((line) =>
        line.kind === 'variant'
          ? { kind: 'variant' as const, id: line.id, quantity: line.quantity }
          : { kind: 'promotion' as const, id: line.id, quantity: line.quantity },
      ),
    );
    notice = `Quitamos ${dropped.length} producto(s) que ya no están disponibles.`;
  }

  const phone = currentBusiness?.whatsapp ?? null;
  const sendHref =
    phone && currentBusiness
      ? whatsappUrl(phone, buildWhatsAppMessage(currentBusiness.name, whatsappLinesOf(lines)))
      : null;

  renderCartDrawer(
    drawer,
    { lines, total: totalOf(lines), sendHref, notice },
    {
      onSetQuantity: (index, quantity) => setQuantity(index, quantity),
      onRemove: (index) => removeItem(index),
      onClear: () => clearCart(),
    },
  );
}

function addVariant(catalogProduct: CatalogProduct): void {
  openProductDetail(catalogProduct, { imageUrl }, ({ variantId, quantity }) => {
    addItem({ kind: 'variant', id: variantId, quantity });
    openDrawer();
  });
}

function addPromotion(catalogPromotion: CatalogPromotion): void {
  const { promotion } = catalogPromotion;
  if (!promotion.is_available || !isAvailableToday(promotion.days)) return;
  addItem({ kind: 'promotion', id: promotion.id, quantity: 1 });
  openDrawer();
}

function subscribeToCart(): void {
  subscribe((items) => {
    setCartCount(countOf(items));
    renderDrawer();
  });
}

export async function bootstrapDemoSite(): Promise<void> {
  const catalogEl = document.getElementById('catalog');
  if (!catalogEl) return;

  try {
    setStatus('Cargando catálogo…');
    const business = await resolveBusiness(supabase, site.businessSlug);
    if (!business) {
      setStatus(`No se encontró el negocio "${site.businessSlug}".`);
      return;
    }
    currentBusiness = business;
    renderShell(business, { imageUrl });

    const catalog = await loadCatalog(supabase, business.id);
    currentCatalog = catalog;
    clearStatus();

    const options: RenderOptions = {
      imageUrl,
      onProductClick: addVariant,
      onPromotionClick: addPromotion,
    };
    renderCatalog(catalogEl, catalog, options);

    const toggle = document.getElementById('cart-toggle');
    toggle?.addEventListener('click', () => {
      const drawer = getDrawer();
      if (drawer) drawer.hidden = !drawer.hidden;
    });

    subscribeToCart();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Error inesperado.');
  }
}
