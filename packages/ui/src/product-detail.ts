import { allergenLabel, dietaryTagLabel, formatPrice, isCategoryUnavailable } from '@carta/core';
import type { CatalogOptionGroup, CatalogProduct, Presentation } from '@carta/core';
import { h } from './dom';
import { createIcon, alert, minus, plus, star, tagIcons } from './icons';
import { tagPill, wireTagTooltips } from './tags';

export interface ProductDetailOptions {
  imageUrl: (path: string | null) => string | null;
}

export interface ProductSelection {
  presentationId: number;
  quantity: number;
  optionIds: number[];
}

function groupHint(optionGroup: CatalogOptionGroup): string | null {
  const { min_select: min, max_select: max } = optionGroup.group;
  if (min >= 1 && max === 1) return 'Elegí una';
  if (min >= 1 && max == null) return `Elegí al menos ${min}`;
  if (min >= 1) return `Elegí entre ${min} y ${max}`;
  if (max === 1) return 'Opcional';
  if (max != null) return `Hasta ${max}`;
  return null;
}

export function openProductDetail(
  catalogProduct: CatalogProduct,
  options: ProductDetailOptions,
  onAdd: (selection: ProductSelection) => void,
): void {
  // Idempotente: comparte el wiring del tooltip con el catálogo.
  wireTagTooltips();
  const { product, presentations, optionGroups } = catalogProduct;
  const categoryUnavailable = isCategoryUnavailable(catalogProduct);
  let selected: Presentation | null = presentations.find((presentation) => presentation.is_available) ?? presentations[0] ?? null;
  let quantity = 1;

  const selectedOptions = new Set<number>();
  for (const optionGroup of optionGroups) {
    for (const option of optionGroup.options) {
      if (option.is_default) selectedOptions.add(option.id);
    }
  }

  const dialog = h('dialog', { class: 'modal' });
  dialog.addEventListener('close', () => dialog.remove());

  const content = h('div', { class: 'detail' });
  const detailTitle = h('h2', { class: 'detail__title' }, product.name);
  // Vendibilidad igual a la de la card: product.is_available + categoría +
  // alguna presentación disponible. Caso parcial (la seleccionada tachada,
  // otras no): el modal deja elegir otra presentación y la estrella sigue.
  // Caso total (ninguna disponible): la card muestra el pill y acá tampoco
  // va estrella — no se recomienda lo no vendible.
  if (
    product.is_recommended &&
    product.is_available &&
    !categoryUnavailable &&
    presentations.some((presentation) => presentation.is_available)
  ) {
    const recommended = h('span', { class: 'card__recommended' });
    recommended.append(
      createIcon(star),
      h('span', { class: 'visually-hidden' }, 'Recomendado de la casa'),
    );
    detailTitle.append(recommended);
  }
  content.append(detailTitle);

  const url = options.imageUrl(product.image_path);
  if (url) {
    const image = h('img', { class: 'card__image', src: url, alt: product.name });
    image.addEventListener('error', () => image.remove(), { once: true });
    content.append(image);
  }

  if (product.description) {
    content.append(h('p', { class: 'card__description' }, product.description));
  }

  if (product.dietary_tags.length > 0 || product.allergens.length > 0) {
    // Mismo componente que la card: pill con tooltip por hover/foco/tap.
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
    content.append(tags);
  }

  const priceEl = h('span', { class: 'price' });
  const quantityEl = h('span', { class: 'detail__quantity' }, '1');

  function selectedOptionsPrice(): number {
    let sum = 0;
    for (const optionGroup of optionGroups) {
      for (const option of optionGroup.options) {
        if (selectedOptions.has(option.id)) sum += Number(option.price_delta);
      }
    }
    return sum;
  }

  function refreshPrice(): void {
    priceEl.textContent = selected
      ? formatPrice(Math.max(0, Number(selected.price) + selectedOptionsPrice()))
      : '';
  }

  function refreshQuantity(): void {
    quantityEl.textContent = String(quantity);
  }

  const chips = h(
    'div',
    { class: 'chips', role: 'group', 'aria-labelledby': 'detail-presentation-label' },
    h(
      'span',
      { class: 'chips__label', id: 'detail-presentation-label' },
      'Elegí una presentación:',
    ),
  );
  // Mismo orden que la card (ascendente por precio): solo display, los
  // objetos son los mismos así que `selected` por disponibilidad intacto.
  const ordered = [...presentations].sort(
    (a, b) => Number(a.price) - Number(b.price) || a.id - b.id,
  );
  for (const presentation of ordered) {
    const chip = h(
      'button',
      { class: 'chip', type: 'button' },
      h('span', { class: 'chip__name' }, presentation.name),
    );
    if (presentation === selected) chip.classList.add('chip--active');
    if (!presentation.is_available) {
      chip.append(h('span', { class: 'chip__status' }, 'No disponible'));
      chip.disabled = true;
    }
    chip.addEventListener('click', () => {
      selected = presentation;
      Array.from(chips.children).forEach((child) => {
        child.classList.toggle('chip--active', child === chip);
      });
      refreshPrice();
      refreshValidation();
    });
    chips.append(chip);
  }
  if (presentations.length > 1) content.append(chips);

  for (const optionGroup of optionGroups) {
    const single = optionGroup.group.max_select === 1;
    const groupEl = h('div', { class: 'option-group' });
    const title = h('div', { class: 'option-group__title' });
    title.append(h('span', {}, optionGroup.group.name));
    const hint = groupHint(optionGroup);
    if (hint) title.append(h('span', { class: 'option-group__hint' }, hint));
    groupEl.append(title);

    for (const option of optionGroup.options) {
      const inputId = `opt-${option.id}`;
      const input = h('input', {
        type: single ? 'radio' : 'checkbox',
        name: `group-${optionGroup.group.id}`,
        id: inputId,
        class: 'option__input',
      });
      input.checked = selectedOptions.has(option.id);
      input.addEventListener('change', () => {
        if (single) {
          for (const other of optionGroup.options) selectedOptions.delete(other.id);
          if (input.checked) selectedOptions.add(option.id);
        } else if (input.checked) {
          const max = optionGroup.group.max_select;
          if (max != null) {
            const count = optionGroup.options.filter((entry) => selectedOptions.has(entry.id)).length;
            if (count >= max) {
              input.checked = false;
              return;
            }
          }
          selectedOptions.add(option.id);
        } else {
          selectedOptions.delete(option.id);
        }
        refreshPrice();
        refreshValidation();
      });

      const label = h('label', { class: 'option', for: inputId });
      label.append(input);
      const delta = Number(option.price_delta);
      const deltaText =
        delta > 0 ? ` +${formatPrice(delta)}` : delta < 0 ? ` −${formatPrice(Math.abs(delta))}` : '';
      label.append(h('span', { class: 'option__name' }, `${option.name}${deltaText}`));
      groupEl.append(label);
    }
    content.append(groupEl);
  }

  const minusButton = h(
    'button',
    { class: 'stepper__button', type: 'button', 'aria-label': 'Restar' },
    createIcon(minus),
  );
  const plusButton = h(
    'button',
    { class: 'stepper__button', type: 'button', 'aria-label': 'Sumar' },
    createIcon(plus),
  );
  minusButton.addEventListener('click', () => {
    if (quantity > 1) {
      quantity -= 1;
      refreshQuantity();
    }
  });
  plusButton.addEventListener('click', () => {
    quantity += 1;
    refreshQuantity();
  });
  const stepper = h('div', { class: 'stepper' }, minusButton, quantityEl, plusButton);

  content.append(h('div', { class: 'detail__row' }, h('span', {}, 'Cantidad'), stepper));
  content.append(h('div', { class: 'detail__row' }, h('span', {}, 'Precio'), priceEl));

  const productUnavailable = !product.is_available;
  const noPresentationAvailable =
    !selected || presentations.every((presentation) => !presentation.is_available);
  const unavailable = productUnavailable || noPresentationAvailable;
  const addLabel = unavailable || categoryUnavailable ? 'No disponible' : 'Agregar al carrito';
  const addButton = h('button', { class: 'btn btn--primary btn--block', type: 'button' }, addLabel);
  if (productUnavailable) {
    content.append(h('p', { class: 'card__badge' }, 'Este producto no está disponible por ahora.'));
  } else if (noPresentationAvailable) {
    content.append(h('p', { class: 'card__badge' }, 'Ninguna presentación está disponible por ahora.'));
  }
  if (categoryUnavailable && catalogProduct.category) {
    content.append(
      h(
        'p',
        { class: 'card__badge' },
        `La categoría "${catalogProduct.category.name}" no está disponible por ahora.`,
      ),
    );
  }

  function refreshValidation(): void {
    let groupsOk = true;
    for (const optionGroup of optionGroups) {
      const count = optionGroup.options.filter((entry) => selectedOptions.has(entry.id)).length;
      const { min_select: min, max_select: max } = optionGroup.group;
      if (count < min || (max != null && count > max)) groupsOk = false;
    }
    addButton.disabled = unavailable || categoryUnavailable || !groupsOk;
  }

  addButton.addEventListener('click', () => {
    if (!selected) return;
    onAdd({
      presentationId: selected.id,
      quantity,
      optionIds: Array.from(selectedOptions).sort((a, b) => a - b),
    });
    dialog.close();
  });

  const closeButton = h('button', { class: 'btn btn--ghost btn--block', type: 'button' }, 'Cerrar');
  closeButton.addEventListener('click', () => dialog.close());

  const footer = h('div', { class: 'modal__footer' }, addButton, closeButton);
  dialog.append(content, footer);
  document.body.append(dialog);

  refreshPrice();
  refreshQuantity();
  refreshValidation();
  dialog.showModal();
}
