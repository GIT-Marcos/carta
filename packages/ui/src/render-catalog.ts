import {
  daysSummary,
  dietaryTagLabel,
  allergenLabel,
  evaluatePromotion,
  formatPrice,
  indexCatalog,
  isAvailableToday,
  isCategoryUnavailable,
} from '@carta/core';
import type {
  Catalog,
  CatalogIndex,
  CatalogProduct,
  CatalogPromotion,
  PromotionEvaluation,
} from '@carta/core';
import { h, clear } from './dom';

export interface RenderOptions {
  imageUrl: (path: string | null) => string | null;
  emptyMessage?: string;
  onProductClick?: (product: CatalogProduct) => void;
  onPromotionClick?: (promotion: CatalogPromotion) => void;
}

export interface CatalogSectionRef {
  id: string;
  title: string;
}

function productImage(
  catalogProduct: CatalogProduct,
  imageUrl: RenderOptions['imageUrl'],
): string | null {
  return imageUrl(catalogProduct.product.image_path);
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function imagePlaceholderIcon(): SVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '32');
  svg.setAttribute('height', '32');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');

  const frame = document.createElementNS(SVG_NS, 'rect');
  frame.setAttribute('x', '3');
  frame.setAttribute('y', '3');
  frame.setAttribute('width', '18');
  frame.setAttribute('height', '18');
  frame.setAttribute('rx', '2');

  const sun = document.createElementNS(SVG_NS, 'circle');
  sun.setAttribute('cx', '9');
  sun.setAttribute('cy', '9');
  sun.setAttribute('r', '2');

  const landscape = document.createElementNS(SVG_NS, 'path');
  landscape.setAttribute('d', 'M21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21');

  svg.append(frame, sun, landscape);
  return svg;
}

function imagePlaceholder(): HTMLElement {
  const placeholder = h('span', {
    class: 'card__image card__image--placeholder',
    'aria-hidden': 'true',
  });
  placeholder.append(
    imagePlaceholderIcon(),
    h('span', { class: 'card__image-label' }, 'Sin foto'),
  );
  return placeholder;
}

function cardImage(src: string, alt: string): HTMLImageElement {
  const img = h('img', { class: 'card__image', src, alt, loading: 'lazy' });
  img.addEventListener('error', () => img.replaceWith(imagePlaceholder()), { once: true });
  return img;
}

interface PromotionItemView {
  quantity: number;
  productName: string;
  presentationName: string;
  imagePath: string | null;
  lineTotal: number;
}

function promotionItemsView(
  catalogPromotion: CatalogPromotion,
  index: CatalogIndex,
): PromotionItemView[] {
  const items: PromotionItemView[] = [];
  for (const item of catalogPromotion.items) {
    const presentation = index.presentations.get(item.presentation_id);
    const catalogProduct = presentation ? index.products.get(presentation.product_id) : undefined;
    if (!presentation || !catalogProduct) continue;
    const lineTotal = item.quantity * Number(presentation.price);
    items.push({
      quantity: item.quantity,
      productName: catalogProduct.product.name,
      presentationName: presentation.name,
      imagePath: catalogProduct.product.image_path,
      lineTotal: Number.isFinite(lineTotal) ? lineTotal : 0,
    });
  }
  return items.sort(
    (a, b) =>
      b.lineTotal - a.lineTotal ||
      a.productName.localeCompare(b.productName, 'es') ||
      a.presentationName.localeCompare(b.presentationName, 'es'),
  );
}

function productCard(catalogProduct: CatalogProduct, options: RenderOptions): HTMLElement {
  const { product, presentations } = catalogProduct;
  const card = h('button', { class: 'card', type: 'button' });

  const url = productImage(catalogProduct, options.imageUrl);
  card.append(url ? cardImage(url, product.name) : imagePlaceholder());

  card.append(h('h3', { class: 'card__name' }, product.name));
  const description = product.description?.trim();
  if (description) {
    card.append(
      h('p', { class: 'card__description card__description--clamp' }, description),
    );
  }

  if (product.dietary_tags.length > 0 || product.allergens.length > 0) {
    const tags = h('div', { class: 'tags' });
    for (const tag of product.dietary_tags) {
      tags.append(h('span', { class: 'tag' }, dietaryTagLabel(tag)));
    }
    for (const allergen of product.allergens) {
      tags.append(h('span', { class: 'tag tag--allergen' }, allergenLabel(allergen)));
    }
    card.append(tags);
  }

  const minPrice = Math.min(...presentations.map((presentation) => Number(presentation.price)));
  card.append(h('span', { class: 'card__price' }, `desde ${formatPrice(minPrice)}`));

  const list = h('ul', { class: 'presentations' });
  for (const presentation of presentations) {
    const item = h('li', { class: 'presentations__item' });
    item.append(h('span', { class: 'presentations__label' }, presentation.name));
    item.append(h('span', { class: 'card__price' }, formatPrice(presentation.price)));
    list.append(item);
  }
  card.append(list);

  const unavailable =
    !product.is_available ||
    presentations.every((presentation) => !presentation.is_available) ||
    isCategoryUnavailable(catalogProduct);
  if (unavailable) {
    card.append(h('span', { class: 'card__badge' }, 'No disponible por ahora'));
  }

  if (options.onProductClick) {
    card.addEventListener('click', () => options.onProductClick?.(catalogProduct));
  }

  return card;
}

function promotionCard(
  catalogPromotion: CatalogPromotion,
  evaluation: PromotionEvaluation,
  index: CatalogIndex,
  options: RenderOptions,
): HTMLElement {
  const { promotion } = catalogPromotion;
  const card = h('button', { class: 'card', type: 'button' });
  const items = promotionItemsView(catalogPromotion, index);

  const image = items
    .map((item) => options.imageUrl(item.imagePath))
    .find((url): url is string => Boolean(url));
  card.append(image ? cardImage(image, '') : imagePlaceholder());

  card.append(h('h3', { class: 'card__name' }, promotion.name));
  if (promotion.description) {
    card.append(h('p', { class: 'card__description' }, promotion.description));
  }
  if (items.length > 0) {
    const includes = h('div', { class: 'promotion-items' });
    includes.append(h('span', { class: 'promotion-items__label' }, 'Incluye'));
    const list = h('ul', { class: 'promotion-items__list' });
    for (const item of items) {
      const row = h('li', { class: 'promotion-items__item' });
      row.append(h('span', { class: 'promotion-items__quantity' }, `${item.quantity}×`));
      row.append(
        h(
          'span',
          { class: 'promotion-items__name' },
          `${item.productName} — ${item.presentationName}`,
        ),
      );
      list.append(row);
    }
    includes.append(list);
    card.append(includes);
  }
  if (evaluation.referencePrice > 0) {
    card.append(
      h(
        'span',
        { class: 'card__savings' },
        `Antes ${formatPrice(evaluation.referencePrice)} · Ahora ${formatPrice(promotion.price)}`,
      ),
    );
  } else {
    card.append(h('span', { class: 'card__price' }, formatPrice(promotion.price)));
  }
  card.append(h('span', { class: 'card__badge' }, daysSummary(promotion.days)));

  if (!promotion.is_available) {
    card.append(h('span', { class: 'card__badge' }, 'No disponible por ahora'));
  } else if (!isAvailableToday(promotion.days)) {
    card.append(h('span', { class: 'card__badge' }, 'No disponible hoy'));
  }
  if (evaluation.unavailableComponents.length > 0) {
    card.append(
      h(
        'span',
        { class: 'card__badge' },
        `No disponible: ${evaluation.unavailableComponents.join(', ')}`,
      ),
    );
  }

  card.disabled = !evaluation.isSellable;
  if (evaluation.isSellable && options.onPromotionClick) {
    card.addEventListener('click', () => options.onPromotionClick?.(catalogPromotion));
  }

  return card;
}

function renderSection(
  title: string,
  id: string,
  cards: HTMLElement[],
  description?: string | null,
): HTMLElement {
  const section = h('section', { class: 'section', id });
  const header = h('div', { class: 'section__header' });
  header.append(h('h2', { class: 'section__title' }, title));
  const descriptionText = description?.trim();
  if (descriptionText) {
    header.append(h('p', { class: 'section__description' }, descriptionText));
  }
  section.append(header);
  const grid = h('div', { class: 'grid' });
  for (const card of cards) grid.append(card);
  section.append(grid);
  return section;
}

export function renderCatalog(
  root: HTMLElement,
  catalog: Catalog,
  options: RenderOptions,
): CatalogSectionRef[] {
  clear(root);

  const sections: CatalogSectionRef[] = [];
  const index = indexCatalog(catalog);
  const promotions = catalog.promotions
    .map((entry) => ({ entry, evaluation: evaluatePromotion(entry, index) }))
    .filter(({ evaluation }) => !evaluation.hiddenComponent);

  if (promotions.length > 0) {
    root.append(
      renderSection(
        'Promociones',
        'promos',
        promotions.map(({ entry, evaluation }) =>
          promotionCard(entry, evaluation, index, options),
        ),
      ),
    );
    sections.push({ id: 'promos', title: 'Promociones' });
  }

  for (const entry of catalog.categories) {
    const id = `cat-${entry.category.id}`;
    root.append(
      renderSection(
        entry.category.name,
        id,
        entry.products.map((product) => productCard(product, options)),
        entry.category.description,
      ),
    );
    sections.push({ id, title: entry.category.name });
  }

  if (catalog.uncategorized.length > 0) {
    root.append(
      renderSection('Otros', 'otros', catalog.uncategorized.map((product) => productCard(product, options))),
    );
    sections.push({ id: 'otros', title: 'Otros' });
  }

  if (
    promotions.length === 0 &&
    catalog.categories.length === 0 &&
    catalog.uncategorized.length === 0
  ) {
    root.append(
      h('p', { class: 'status' }, options.emptyMessage ?? 'No hay productos disponibles por ahora.'),
    );
  }

  return sections;
}
