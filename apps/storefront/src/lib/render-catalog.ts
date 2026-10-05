import { daysSummary, formatPrice, isAvailableToday } from '@pedidos/core';
import type { Catalog, CatalogProduct, CatalogPromotion } from './catalog';
import { h, clear } from './dom';
import { imageUrl } from './images';

export type ProductClickHandler = (catalogProduct: CatalogProduct) => void;
export type PromotionClickHandler = (catalogPromotion: CatalogPromotion) => void;

function productCard(catalogProduct: CatalogProduct, onClick: ProductClickHandler): HTMLElement {
  const { product, variants } = catalogProduct;
  const card = h('button', { class: 'card', type: 'button' });

  const url = imageUrl(product.image_path) ?? imageUrl(variants[0]?.image_path ?? null);
  if (url) {
    card.append(h('img', { class: 'card__image', src: url, alt: product.name, loading: 'lazy' }));
  }

  card.append(h('span', { class: 'card__name' }, product.name));
  if (product.description) {
    card.append(h('p', { class: 'card__description' }, product.description));
  }

  const minPrice = Math.min(...variants.map((variant) => Number(variant.price)));
  card.append(h('span', { class: 'card__price' }, `desde ${formatPrice(minPrice)}`));

  const unavailable = !product.is_available || variants.every((variant) => !variant.is_available);
  if (unavailable) {
    card.append(h('span', { class: 'card__badge' }, 'No disponible por ahora'));
  }

  card.addEventListener('click', () => onClick(catalogProduct));
  return card;
}

function promotionCard(catalogPromotion: CatalogPromotion, onClick: PromotionClickHandler): HTMLElement {
  const { promotion } = catalogPromotion;
  const card = h('button', { class: 'card', type: 'button' });

  card.append(h('span', { class: 'card__name' }, promotion.name));
  if (promotion.description) {
    card.append(h('p', { class: 'card__description' }, promotion.description));
  }
  card.append(h('span', { class: 'card__price' }, formatPrice(promotion.price)));
  card.append(h('span', { class: 'card__badge' }, daysSummary(promotion.days)));

  if (!promotion.is_available) {
    card.append(h('span', { class: 'card__badge' }, 'No disponible por ahora'));
  } else if (!isAvailableToday(promotion.days)) {
    card.append(h('span', { class: 'card__badge' }, 'No disponible hoy'));
  }

  card.addEventListener('click', () => onClick(catalogPromotion));
  return card;
}

function renderSection(title: string, id: string | null, cards: HTMLElement[]): HTMLElement {
  const section = h('section', { class: 'section', id: id ?? false });
  section.append(h('h2', { class: 'section__title' }, title));
  const grid = h('div', { class: 'grid' });
  for (const card of cards) grid.append(card);
  section.append(grid);
  return section;
}

export function renderCatalog(
  root: HTMLElement,
  catalog: Catalog,
  onProductClick: ProductClickHandler,
  onPromotionClick: PromotionClickHandler,
): void {
  clear(root);

  if (catalog.promotions.length > 0) {
    root.append(
      renderSection(
        'Promociones',
        null,
        catalog.promotions.map((promotion) => promotionCard(promotion, onPromotionClick)),
      ),
    );
  }

  for (const entry of catalog.categories) {
    root.append(
      renderSection(
        entry.category.name,
        `cat-${entry.category.id}`,
        entry.products.map((product) => productCard(product, onProductClick)),
      ),
    );
  }

  if (catalog.uncategorized.length > 0) {
    root.append(
      renderSection('Otros', null, catalog.uncategorized.map((product) => productCard(product, onProductClick))),
    );
  }

  if (
    catalog.promotions.length === 0 &&
    catalog.categories.length === 0 &&
    catalog.uncategorized.length === 0
  ) {
    root.append(h('p', { class: 'status' }, 'No hay productos disponibles por ahora.'));
  }
}
