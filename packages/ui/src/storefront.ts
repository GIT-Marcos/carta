// Bootstrap compartido del sitio público: resuelve el negocio, carga el catálogo,
// renderiza shell + catálogo + carrito/WhatsApp y se suscribe al carrito.
// Cada app/sitio lo llama pasando su cliente Supabase, su slug y la URL pública.
//
// Contrato DOM (ids que el sitio debe proveer):
//   #catalog, #cart-drawer, #cart-toggle, #cart-count, #status,
//   #store-name, #store-logo, #store-footer
import {
  addItem,
  buildWhatsAppMessage,
  clearCart,
  countOf,
  evaluatePromotion,
  getItems,
  indexCatalog,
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
import type { SupabaseClient } from '@supabase/supabase-js';
import { renderCartDrawer, setCartCount } from './cart-drawer';
import { openProductDetail } from './product-detail';
import { renderCatalog } from './render-catalog';
import type { RenderOptions } from './render-catalog';
import { renderShell } from './shell';
import { clearStatus, setStatus } from './status';

const IMAGE_BUCKET = 'product-images';

export interface StorefrontConfig {
  supabase: SupabaseClient;
  businessSlug: string;
  supabaseUrl: string;
}

function buildImageUrl(supabaseUrl: string): RenderOptions['imageUrl'] {
  return (path) => (path ? storagePublicUrl(supabaseUrl, IMAGE_BUCKET, path) : null);
}

function getDrawer(): HTMLElement | null {
  return document.getElementById('cart-drawer');
}

function openDrawer(): void {
  const drawer = getDrawer();
  if (drawer) drawer.hidden = false;
}

function renderDrawer(catalog: Catalog, business: Business): void {
  const drawer = getDrawer();
  if (!drawer) return;

  const { lines, dropped } = resolveCart(catalog, getItems());
  let notice: string | null = null;
  if (dropped.length > 0) {
    setItems(
      lines.map((line) =>
        line.kind === 'variant'
          ? {
              kind: 'variant' as const,
              id: line.id,
              quantity: line.quantity,
              options: line.options.map((option) => option.id),
            }
          : { kind: 'promotion' as const, id: line.id, quantity: line.quantity },
      ),
    );
    notice = `Quitamos ${dropped.length} producto(s) que ya no están disponibles.`;
  }

  const phone = business.whatsapp ?? null;
  const sendHref = phone
    ? whatsappUrl(phone, buildWhatsAppMessage(business.name, whatsappLinesOf(lines)))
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

function addVariant(catalogProduct: CatalogProduct, imageUrl: RenderOptions['imageUrl']): void {
  openProductDetail(catalogProduct, { imageUrl }, ({ variantId, quantity, optionIds }) => {
    addItem({ kind: 'variant', id: variantId, quantity, options: optionIds });
    openDrawer();
  });
}

function addPromotion(catalog: Catalog, catalogPromotion: CatalogPromotion): void {
  if (!evaluatePromotion(catalogPromotion, indexCatalog(catalog)).isSellable) return;
  addItem({ kind: 'promotion', id: catalogPromotion.promotion.id, quantity: 1 });
  openDrawer();
}

export async function bootstrapStorefront(config: StorefrontConfig): Promise<void> {
  const { supabase, businessSlug, supabaseUrl } = config;
  const imageUrl = buildImageUrl(supabaseUrl);
  const catalogEl = document.getElementById('catalog');
  if (!catalogEl) return;

  try {
    setStatus('Cargando catálogo…');
    const business = await resolveBusiness(supabase, businessSlug);
    if (!business) {
      setStatus(`No se encontró el negocio "${businessSlug}".`);
      return;
    }
    renderShell(business, { imageUrl });

    const catalog = await loadCatalog(supabase, business.id);
    clearStatus();

    const options: RenderOptions = {
      imageUrl,
      onProductClick: (catalogProduct) => addVariant(catalogProduct, imageUrl),
      onPromotionClick: (entry) => addPromotion(catalog, entry),
    };
    renderCatalog(catalogEl, catalog, options);

    const toggle = document.getElementById('cart-toggle');
    toggle?.addEventListener('click', () => {
      const drawer = getDrawer();
      if (drawer) drawer.hidden = !drawer.hidden;
    });

    subscribe((items) => {
      setCartCount(countOf(items));
      renderDrawer(catalog, business);
    });
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Error inesperado.');
  }
}