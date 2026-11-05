// Extracción temprana (1 consumidor) por decisión de Etapa 1.
// El ADR 0005 preveía crear packages/ui recién con ≥2 apps consumidoras;
// se adelanta aquí para compartir estilos y helpers de DOM con los sitios.
export { h, clear } from './dom';
export type { Attrs } from './dom';
export { setStatus, clearStatus } from './status';
export { mountCatalogChips } from './catalog-chips';
export { renderCatalogSkeleton, clearCatalogSkeleton } from './loading-skeleton';
export { renderCatalog } from './render-catalog';
export type { RenderOptions } from './render-catalog';
export { renderShell } from './shell';
export { renderCartDrawer, setCartCount } from './cart-drawer';
export type { CartDrawerView, CartDrawerHandlers } from './cart-drawer';
export { openProductDetail } from './product-detail';
export type { ProductDetailOptions, ProductSelection } from './product-detail';
export { bootstrapStorefront } from './storefront';
export type { StorefrontConfig } from './storefront';
