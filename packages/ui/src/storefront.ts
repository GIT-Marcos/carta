// Bootstrap compartido del sitio público: resuelve el negocio, carga el catálogo,
// renderiza shell + catálogo + carrito/WhatsApp y se suscribe al carrito.
// Cada app/sitio lo llama pasando su cliente Supabase, su slug, la URL pública y, opcionalmente, los medios de pago del footer (por Config; sin id nuevo de DOM).
//
// Contrato DOM (ids que el sitio debe proveer):
//   #catalog, #cart-drawer (<dialog>), #cart-toggle (aria-controls/aria-expanded),
//   #cart-count, #cart-status, #status, #store-name, #store-status, #store-logo,
//   #intro-logo (opcional), #store-footer
//   #store-status — badge abierto/cerrado (SSG lo inicia hidden; el sitio que no lo provea no muestra badge).
import {
  addItem,
  buildWhatsAppMessage,
  cardImagePath,
  classifyBaseError,
  clearCart,
  countOf,
  DELIVERY_FEE_LABEL,
  deliveryFeeOf,
  evaluatePromotion,
  getItems,
  indexCatalog,
  loadBusinessHours,
  loadCatalog,
  removeItem,
  resolveBusiness,
  resolveCart,
  setItems,
  setQuantity,
  storagePublicUrl,
  subscribe,
  totalWithDelivery,
  whatsappLinesOf,
  whatsappUrl,
} from '@carta/core';
import type {
  Business,
  CartItem,
  Catalog,
  CatalogFilterResult,
  CatalogProduct,
  CatalogPromotion,
  DeliveryMode,
  ResolvedLine,
} from '@carta/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import { renderCartDrawer, setCartCount } from './cart-drawer';
import type { CartDrawerHandlers, CartDrawerView } from './cart-drawer';
import { mountCatalogIndex } from './catalog-index';
import type { CatalogIndexController } from './catalog-index';
import { mountCatalogFilters, NO_MATCHES_MESSAGE } from './catalog-filters';
import { mountCatalogViewToggle } from './catalog-view';
import { openProductDetail } from './product-detail';
import { renderCatalog } from './render-catalog';
import type { RenderOptions } from './render-catalog';
import { renderHours } from './render-hours';
import { renderOpenStatus } from './render-open-status';
import { renderJsonLd, renderShell } from './shell';
import { storefrontErrorMessage } from './errors';
import { observeHeaderHeight } from './header-size';
import { renderCatalogSkeleton, clearCatalogSkeleton } from './loading-skeleton';
import { clearStatus, setStatus, setStatusVisuallyHidden } from './status';

const IMAGE_BUCKET = 'product-images';

export interface StorefrontConfig {
  supabase: SupabaseClient;
  businessSlug: string;
  supabaseUrl: string;
  payments?: readonly string[];
}

function buildImageUrl(supabaseUrl: string): RenderOptions['imageUrl'] {
  return (path) => (path ? storagePublicUrl(supabaseUrl, IMAGE_BUCKET, path) : null);
}

function buildCardImageUrl(supabaseUrl: string): (path: string | null) => string | null {
  return (path) =>
    path ? storagePublicUrl(supabaseUrl, IMAGE_BUCKET, cardImagePath(path)) : null;
}

function getDrawer(): HTMLDialogElement | null {
  return document.querySelector<HTMLDialogElement>('#cart-drawer');
}

function getToggle(): HTMLButtonElement | null {
  return document.querySelector<HTMLButtonElement>('#cart-toggle');
}

function syncDrawerState(open: boolean): void {
  const toggle = getToggle();
  if (!toggle) return;
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Cerrar carrito' : 'Abrir carrito');
}

function openDrawer(): void {
  const drawer = getDrawer();
  if (!drawer || drawer.open) return;
  drawer.showModal();
  syncDrawerState(true);
}

function toCartItems(lines: ResolvedLine[]): CartItem[] {
  return lines.map((line) =>
    line.kind === 'presentation'
      ? {
          kind: 'presentation' as const,
          id: line.id,
          quantity: line.quantity,
          options: line.options.map((option) => option.id),
        }
      : { kind: 'promotion' as const, id: line.id, quantity: line.quantity },
  );
}

let deliveryMode: DeliveryMode = 'pickup'; // runtime: nunca se persiste (brief anti-goals; default pickup = los clientes de retiro no ven ningún fee).

function buildCartDrawerView(catalog: Catalog, business: Business, notice: string | null): CartDrawerView {
  const { lines } = resolveCart(catalog, getItems());
  const fee = deliveryFeeOf(business);
  const total = totalWithDelivery(lines, deliveryMode, business);
  const deliveryDetails =
    fee !== null && deliveryMode === 'delivery' && lines.length > 0
      ? { label: DELIVERY_FEE_LABEL, fee }
      : undefined;
  const phone = business.whatsapp ?? null;
  const sendHref = phone
    ? whatsappUrl(
        phone,
        buildWhatsAppMessage(
          business.name,
          whatsappLinesOf(lines),
          deliveryDetails ? { delivery: deliveryDetails, total } : undefined,
        ),
      )
    : null;
  return { lines, total, sendHref, notice, delivery: fee !== null ? { fee, mode: deliveryMode } : null };
}

function renderDrawer(
  catalog: Catalog,
  business: Business,
  notice: string | null,
  handlers: CartDrawerHandlers,
): void {
  const drawer = getDrawer();
  if (!drawer) return;
  renderCartDrawer(drawer, buildCartDrawerView(catalog, business, notice), handlers);
}

function addPresentation(catalogProduct: CatalogProduct, imageUrl: RenderOptions['imageUrl']): void {
  openProductDetail(catalogProduct, { imageUrl }, ({ presentationId, quantity, optionIds }) => {
    addItem({ kind: 'presentation', id: presentationId, quantity, options: optionIds });
    queueMicrotask(openDrawer);
  });
}

function addPromotion(catalog: Catalog, catalogPromotion: CatalogPromotion): void {
  if (!evaluatePromotion(catalogPromotion, indexCatalog(catalog)).isSellable) return;
  addItem({ kind: 'promotion', id: catalogPromotion.promotion.id, quantity: 1 });
  openDrawer();
}

export async function bootstrapStorefront(config: StorefrontConfig): Promise<void> {
  const { supabase, businessSlug, supabaseUrl, payments } = config;
  const imageUrl = buildImageUrl(supabaseUrl);
  const cardImageUrl = buildCardImageUrl(supabaseUrl);
  const catalogEl = document.getElementById('catalog');
  if (!catalogEl) return;

  observeHeaderHeight();

  try {
    setStatus('Cargando catálogo…');
    setStatusVisuallyHidden(true);
    renderCatalogSkeleton(catalogEl);
    const business = await resolveBusiness(supabase, businessSlug);
    if (!business) {
      clearCatalogSkeleton(catalogEl);
      setStatus(`No se encontró el negocio "${businessSlug}".`);
      return;
    }
    renderShell(business, { imageUrl, payments });

    void loadBusinessHours(supabase, business.id)
      .then((hours) => {
        renderOpenStatus(hours, new Date());
        renderHours(hours);
        renderJsonLd(business, hours);
      })
      .catch((error) => console.error('[storefront:hours]', error));

    const catalog = await loadCatalog(supabase, business.id);
    clearStatus();
    clearCatalogSkeleton(catalogEl);
    setStatusVisuallyHidden(false);

    const options: RenderOptions = {
      imageUrl,
      cardImageUrl,
      onProductClick: (catalogProduct) => addPresentation(catalogProduct, imageUrl),
      onPromotionClick: (entry) => addPromotion(catalog, entry),
    };
    let index: CatalogIndexController | null = null;
    let indexMounted = false;
    const renderResults = (resultsEl: HTMLElement, result: CatalogFilterResult): void => {
      const sections = renderCatalog(resultsEl, result, {
        ...options,
        emptyMessage: result.active ? NO_MATCHES_MESSAGE : undefined,
      });
      if (!indexMounted) {
        indexMounted = true;
        index = mountCatalogIndex(sections);
        if (index) {
          catalogEl.prepend(index.element);
          index.scrollToInitialHash();
        }
      }
      index?.setVisible(!result.active);
    };
    mountCatalogFilters(catalogEl, catalog, renderResults);
    mountCatalogViewToggle(catalogEl);

    // El catálogo es un snapshot de la página: después de esta limpieza no puede
    // haber nuevos descartes dentro del listener. Por eso setItems se llama una sola vez, acá.
    const initial = resolveCart(catalog, getItems());
    let pendingNotice: string | null = null;
    if (initial.dropped.length > 0) {
      pendingNotice = `Quitamos ${initial.dropped.length} ${initial.dropped.length === 1 ? 'artículo' : 'artículos'} que ya no están disponibles o cambiaron sus opciones.`;
      setItems(toCartItems(initial.lines));
    }

    const drawer = getDrawer();
    drawer?.addEventListener('close', () => {
      syncDrawerState(false);
      getToggle()?.focus();
    });
    drawer?.addEventListener('click', (event) => {
      if (event.target === drawer) drawer?.close();
    });

    const toggle = getToggle();
    toggle?.addEventListener('click', () => {
      const current = getDrawer();
      if (current?.open) current.close();
      else openDrawer();
    });
    syncDrawerState(false);

    const drawerHandlers: CartDrawerHandlers = {
      onSetQuantity: setQuantity,
      onRemove: removeItem,
      onClear: clearCart,
      onDeliveryModeChange: (mode) => {
        deliveryMode = mode;
        renderDrawer(catalog, business, null, drawerHandlers);
      },
    };

    subscribe((items) => {
      setCartCount(countOf(items));
      renderDrawer(catalog, business, pendingNotice, drawerHandlers);
      pendingNotice = null;
    });
  } catch (error) {
    clearCatalogSkeleton(catalogEl);
    console.error('[storefront]', error);
    setStatus(storefrontErrorMessage(classifyBaseError(error)));
  }
}
