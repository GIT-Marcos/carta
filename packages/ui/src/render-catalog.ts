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
import { createIcon, alert, image, star, tagIcons } from './icons';
import { tagPill, wireTagTooltips } from './tags';

export interface RenderOptions {
  imageUrl: (path: string | null) => string | null;
  cardImageUrl?: (path: string | null) => string | null;
  emptyMessage?: string;
  onProductClick?: (product: CatalogProduct) => void;
  onPromotionClick?: (promotion: CatalogPromotion) => void;
}

export interface CatalogSectionRef {
  id: string;
  title: string;
}

function imagePlaceholder(): HTMLElement {
  const placeholder = h('span', {
    class: 'card__image card__image--placeholder',
    'aria-hidden': 'true',
  });
  placeholder.append(
    createIcon(image, { size: '32' }),
    h('span', { class: 'card__image-label' }, 'Sin foto'),
  );
  return placeholder;
}

function cardImage(
  src: string,
  alt: string,
  fallbackSrc: string | null = null,
): HTMLImageElement {
  const img = h('img', { class: 'card__image', src, alt, loading: 'lazy' });
  let usedFallback = false;
  img.addEventListener('error', () => {
    if (!usedFallback && fallbackSrc && fallbackSrc !== src) {
      usedFallback = true;
      img.src = fallbackSrc;
      return;
    }
    img.replaceWith(imagePlaceholder());
  });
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
  const unavailable =
    !product.is_available ||
    presentations.every((presentation) => !presentation.is_available) ||
    isCategoryUnavailable(catalogProduct);
  // Contenedor no interactivo: el hit-area de toda la card es el ::after de
  // .card__action (patrón stretched). Los tags son botones hermanos elevados.
  const card = h('div', { class: unavailable ? 'card card--unavailable' : 'card' });

  const fullUrl = options.imageUrl(product.image_path);
  const cardUrl = options.cardImageUrl ? options.cardImageUrl(product.image_path) : fullUrl;
  // La foto es decorativa: quien la describe es el label del botón primario.
  card.append(cardUrl ? cardImage(cardUrl, '', fullUrl) : imagePlaceholder());

  const name = h('h3', { class: 'card__name' });
  const action = h('button', { class: 'card__action', type: 'button' }, product.name);
  name.append(action);
  if (unavailable) {
    const statusId = `product-${product.id}-status`;
    name.append(h('span', { class: 'card__status', id: statusId }, 'No disponible'));
    action.setAttribute('aria-describedby', statusId);
  } else if (product.is_recommended) {
    // Misma mecánica que los tags: icono + texto oculto (WCAG 1.1.1).
    // El marcador no se recomienda de lo no vendible: por eso vive en la
    // rama else del pill, y no como condición independiente.
    const recommended = h('span', { class: 'card__recommended' });
    recommended.append(
      createIcon(star),
      h('span', { class: 'visually-hidden' }, 'Recomendado de la casa'),
    );
    name.append(recommended);
  }
  card.append(name);
  const description = product.description?.trim();
  if (description) {
    card.append(
      h(
        'span',
        { class: 'card__description-wrap' },
        h('span', { class: 'card__description card__description--clamp' }, description),
      ),
    );
  }

  if (product.dietary_tags.length > 0 || product.allergens.length > 0) {
    const tags = h('div', { class: 'tags' });
    for (const tag of product.dietary_tags) {
      tags.append(tagPill('tag', tagIcons[tag], dietaryTagLabel(tag)));
    }
    if (product.allergens.length > 0) {
      tags.append(h('span', { class: 'tags__label' }, createIcon(alert), 'Contiene:'));
    }
    for (const allergen of product.allergens) {
      tags.append(tagPill('tag tag--allergen', tagIcons[allergen], allergenLabel(allergen)));
    }
    card.append(tags);
  }

  const foot = h('div', { class: 'card__foot' });

  // La lista siempre se renderiza: el nombre de la presentación (unidad,
  // porción, tamaño) es la información de compra, exista o no elección.
  // El precio vive en cada fila (orden ascendente): sin monto titular que
  // duplique el mínimo.
  const list = h('ul', { class: 'presentations' });
  const sorted = [...presentations].sort(
    (a, b) => Number(a.price) - Number(b.price) || a.id - b.id,
  );
  for (const presentation of sorted) {
    const item = h('li', {
      class: presentation.is_available
        ? 'presentations__item'
        : 'presentations__item presentations__item--unavailable',
    });
    const label = h('span', { class: 'presentations__label' }, presentation.name);
    if (!presentation.is_available) {
      label.append(h('span', { class: 'visually-hidden' }, ' (no disponible)'));
    }
    item.append(label);
    item.append(h('span', { class: 'card__price' }, formatPrice(presentation.price)));
    list.append(item);
  }
  foot.append(list);

  card.append(foot);

  if (options.onProductClick) {
    action.addEventListener('click', () => options.onProductClick?.(catalogProduct));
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
  const card = h('div', { class: evaluation.isSellable ? 'card' : 'card card--unavailable' });
  const items = promotionItemsView(catalogPromotion, index);

  const firstWithImage = items.find(
    (item): item is PromotionItemView & { imagePath: string } => item.imagePath !== null,
  );
  if (firstWithImage) {
    const fullUrl = options.imageUrl(firstWithImage.imagePath);
    const cardUrl = (options.cardImageUrl ?? options.imageUrl)(firstWithImage.imagePath);
    card.append(cardUrl ? cardImage(cardUrl, '', fullUrl) : imagePlaceholder());
  } else {
    card.append(imagePlaceholder());
  }

  const name = h('h3', { class: 'card__name' });
  if (evaluation.isSellable) {
    const action = h('button', { class: 'card__action', type: 'button' }, promotion.name);
    name.append(action);
    if (options.onPromotionClick) {
      action.addEventListener('click', () => options.onPromotionClick?.(catalogPromotion));
    }
  } else {
    // Promo no vendible: card estática, sin acción. La info queda legible.
    name.append(promotion.name);
  }
  if (!promotion.is_available) {
    name.append(h('span', { class: 'card__status' }, 'No disponible por ahora'));
  } else if (!isAvailableToday(promotion.days)) {
    name.append(h('span', { class: 'card__status' }, 'No disponible hoy'));
  }
  if (evaluation.unavailableComponents.length > 0) {
    name.append(
      h(
        'span',
        { class: 'card__status' },
        `No disponible: ${evaluation.unavailableComponents.join(', ')}`,
      ),
    );
  }
  card.append(name);
  if (promotion.description) {
    card.append(
      h(
        'span',
        { class: 'card__description-wrap' },
        h('span', { class: 'card__description' }, promotion.description),
      ),
    );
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
  const foot = h('div', { class: 'card__foot' });
  if (evaluation.referencePrice > 0) {
    foot.append(
      h(
        'span',
        { class: 'card__savings' },
        'Antes ',
        h('s', {}, formatPrice(evaluation.referencePrice)),
        ' · Ahora ',
        h('strong', { class: 'card__savings-now' }, formatPrice(promotion.price)),
      ),
    );
  } else {
    foot.append(h('span', { class: 'card__price' }, formatPrice(promotion.price)));
  }
  const hasStatus =
    !promotion.is_available ||
    !isAvailableToday(promotion.days) ||
    evaluation.unavailableComponents.length > 0;
  if (!hasStatus) {
    foot.append(h('span', { class: 'card__badge' }, daysSummary(promotion.days)));
  }
  card.append(foot);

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
  wireTagTooltips();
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
