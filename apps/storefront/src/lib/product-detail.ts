import { formatPrice, type Variant } from '@pedidos/core';
import type { CatalogProduct } from './catalog';
import { h } from './dom';
import { imageUrl } from './images';

export interface ProductSelection {
  productName: string;
  variant: Variant;
  quantity: number;
}

function variantLabel(variant: Variant): string {
  return variant.size ? `${variant.name} (${variant.size})` : variant.name;
}

export function openProductDetail(
  catalogProduct: CatalogProduct,
  onAdd: (selection: ProductSelection) => void,
): void {
  const { product, variants } = catalogProduct;
  let selected: Variant | null = variants.find((variant) => variant.is_available) ?? variants[0] ?? null;
  let quantity = 1;

  const dialog = h('dialog', { class: 'modal' });
  dialog.addEventListener('close', () => dialog.remove());

  const content = h('div', { class: 'detail' });
  content.append(h('h2', { class: 'section__title' }, product.name));
  if (product.description) {
    content.append(h('p', { class: 'card__description' }, product.description));
  }

  const url = imageUrl(product.image_path) ?? imageUrl(selected?.image_path ?? null);
  if (url) {
    content.append(h('img', { class: 'card__image', src: url, alt: product.name }));
  }

  const priceEl = h('span', { class: 'card__price' });
  const quantityEl = h('span', { class: 'card__name' }, '1');

  function refreshPrice(): void {
    priceEl.textContent = selected ? formatPrice(selected.price) : '';
  }
  function refreshQuantity(): void {
    quantityEl.textContent = String(quantity);
  }

  const chips = h('div', { class: 'chips' });
  for (const variant of variants) {
    const chip = h('button', { class: 'chip', type: 'button' }, variantLabel(variant));
    if (variant === selected) chip.classList.add('chip--active');
    if (!variant.is_available) chip.disabled = true;
    chip.addEventListener('click', () => {
      selected = variant;
      for (const child of chips.children) {
        child.classList.toggle('chip--active', child === chip);
      }
      refreshPrice();
    });
    chips.append(chip);
  }
  if (variants.length > 1) content.append(chips);

  const minus = h('button', { class: 'stepper__button', type: 'button', 'aria-label': 'Restar' }, '−');
  const plus = h('button', { class: 'stepper__button', type: 'button', 'aria-label': 'Sumar' }, '+');
  minus.addEventListener('click', () => {
    if (quantity > 1) {
      quantity -= 1;
      refreshQuantity();
    }
  });
  plus.addEventListener('click', () => {
    quantity += 1;
    refreshQuantity();
  });
  const stepper = h('div', { class: 'stepper' }, minus, quantityEl, plus);

  const priceRow = h('div', { class: 'detail__row' }, h('span', {}, 'Cantidad'), stepper);
  const totalRow = h('div', { class: 'detail__row' }, h('span', {}, 'Precio'), priceEl);
  content.append(priceRow, totalRow);

  const addButton = h('button', { class: 'btn btn--primary btn--block', type: 'button' }, 'Agregar al carrito');
  const unavailable = !product.is_available || !selected || !selected.is_available;
  if (unavailable) {
    addButton.disabled = true;
    content.append(h('p', { class: 'card__badge' }, 'No disponible por ahora'));
  }
  addButton.addEventListener('click', () => {
    if (!selected) return;
    onAdd({ productName: product.name, variant: selected, quantity });
    dialog.close();
  });

  const closeButton = h('button', { class: 'btn btn--ghost btn--block', type: 'button' }, 'Cerrar');
  closeButton.addEventListener('click', () => dialog.close());

  content.append(addButton, closeButton);
  dialog.append(content);
  document.body.append(dialog);

  refreshPrice();
  refreshQuantity();
  dialog.showModal();
}
