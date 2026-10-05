import { buildWhatsAppMessage, formatPrice, whatsappUrl } from '@pedidos/core';
import { countOf, totalOf, clearCart, getItems, removeItem, setQuantity, subscribe, type CartItem } from './cart';
import { h, clear } from './dom';
import { getActiveBusiness } from './session';

function toLine(item: CartItem): { quantity: number; label: string; unit?: string } {
  return item.kind === 'variant'
    ? { quantity: item.quantity, label: item.label, unit: item.unit }
    : { quantity: item.quantity, label: item.label };
}

function renderDrawer(drawer: HTMLElement): void {
  clear(drawer);

  const header = h('div', { class: 'drawer__header' }, h('strong', {}, 'Carrito'));
  const closeButton = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Cerrar');
  closeButton.addEventListener('click', () => {
    drawer.hidden = true;
  });
  header.append(closeButton);

  const list = h('div', { class: 'drawer__items' });
  const items = getItems();
  if (items.length === 0) {
    list.append(h('p', { class: 'status' }, 'El carrito está vacío.'));
  }
  items.forEach((item, index) => {
    const row = h('div', { class: 'cart-item' });

    const info = h('div', {});
    info.append(h('div', { class: 'cart-item__name' }, item.label));
    info.append(
      h('div', { class: 'cart-item__price' }, `${formatPrice(item.price)} × ${item.quantity}`),
    );

    const minus = h('button', { class: 'stepper__button', type: 'button', 'aria-label': 'Restar' }, '−');
    const quantity = h('span', {}, String(item.quantity));
    const plus = h('button', { class: 'stepper__button', type: 'button', 'aria-label': 'Sumar' }, '+');
    minus.addEventListener('click', () => setQuantity(index, item.quantity - 1));
    plus.addEventListener('click', () => setQuantity(index, item.quantity + 1));
    const stepper = h('div', { class: 'stepper' }, minus, quantity, plus);

    const removeButton = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Quitar');
    removeButton.addEventListener('click', () => removeItem(index));

    row.append(info, stepper, removeButton);
    list.append(row);
  });

  const footer = h('div', { class: 'drawer__footer' });
  footer.append(
    h(
      'div',
      { class: 'detail__row' },
      h('span', {}, 'Total'),
      h('span', { class: 'card__price' }, formatPrice(totalOf(items))),
    ),
  );

  const phone = getActiveBusiness()?.whatsapp ?? null;
  if (items.length > 0) {
    if (phone) {
      const businessName = getActiveBusiness()?.name ?? '';
      const message = buildWhatsAppMessage(businessName, items.map(toLine));
      footer.append(
        h(
          'a',
          {
            class: 'btn btn--primary btn--block',
            href: whatsappUrl(phone, message),
            target: '_blank',
            rel: 'noopener',
          },
          'Enviar por WhatsApp',
        ),
      );
    } else {
      footer.append(h('p', { class: 'card__badge' }, 'El negocio no tiene WhatsApp configurado.'));
    }
  }

  const clearButton = h('button', { class: 'btn btn--ghost btn--block', type: 'button' }, 'Vaciar carrito');
  clearButton.addEventListener('click', () => clearCart());
  footer.append(clearButton);

  drawer.append(header, list, footer);
}

export function openCartDrawer(): void {
  const drawer = document.getElementById('cart-drawer');
  if (drawer) drawer.hidden = false;
}

export function initCartDrawer(): void {
  const drawer = document.getElementById('cart-drawer');
  const toggle = document.getElementById('cart-toggle');
  const countEl = document.getElementById('cart-count');
  if (!drawer || !toggle) return;

  toggle.addEventListener('click', () => {
    drawer.hidden = !drawer.hidden;
  });

  subscribe((items) => {
    if (countEl) {
      const count = countOf(items);
      countEl.textContent = String(count);
      countEl.hidden = count === 0;
    }
    renderDrawer(drawer);
  });
}
