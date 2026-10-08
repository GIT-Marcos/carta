import { formatPrice } from '@pedidos/core';
import type { ResolvedLine } from '@pedidos/core';
import { h, clear } from './dom';

export interface CartDrawerView {
  lines: ResolvedLine[];
  total: number;
  sendHref: string | null;
  notice: string | null;
}

export interface CartDrawerHandlers {
  onSetQuantity: (index: number, quantity: number) => void;
  onRemove: (index: number) => void;
  onClear: () => void;
}

// Contrato: opera sobre #cart-count del sitio.
export function setCartCount(count: number): void {
  const el = document.getElementById('cart-count');
  if (el) {
    el.textContent = String(count);
    el.hidden = count === 0;
  }
}

export function renderCartDrawer(
  root: HTMLElement,
  view: CartDrawerView,
  handlers: CartDrawerHandlers,
): void {
  clear(root);

  const header = h('div', { class: 'drawer__header' });
  header.append(h('strong', {}, 'Carrito'));
  const closeButton = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Cerrar');
  closeButton.addEventListener('click', () => {
    root.hidden = true;
  });
  header.append(closeButton);

  const list = h('div', { class: 'drawer__items' });
  if (view.lines.length === 0) {
    list.append(h('p', { class: 'status' }, 'El carrito está vacío.'));
  }
  view.lines.forEach((line, index) => {
    const row = h('div', { class: 'cart-item' });

    const info = h('div', {});
    info.append(h('div', { class: 'cart-item__name' }, line.label));
    if (line.kind === 'variant' && line.options.length > 0) {
      info.append(
        h('div', { class: 'cart-item__options' }, line.options.map((option) => option.name).join(', ')),
      );
    }
    info.append(h('div', { class: 'cart-item__price' }, `${formatPrice(line.price)} × ${line.quantity}`));

    const minus = h('button', { class: 'stepper__button', type: 'button', 'aria-label': 'Restar' }, '−');
    const quantity = h('span', {}, String(line.quantity));
    const plus = h('button', { class: 'stepper__button', type: 'button', 'aria-label': 'Sumar' }, '+');
    minus.addEventListener('click', () => handlers.onSetQuantity(index, line.quantity - 1));
    plus.addEventListener('click', () => handlers.onSetQuantity(index, line.quantity + 1));
    const stepper = h('div', { class: 'stepper' }, minus, quantity, plus);

    const removeButton = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Quitar');
    removeButton.addEventListener('click', () => handlers.onRemove(index));

    row.append(info, stepper, removeButton);
    list.append(row);
  });

  const footer = h('div', { class: 'drawer__footer' });
  if (view.notice) {
    footer.append(h('p', { class: 'card__badge' }, view.notice));
  }
  footer.append(
    h(
      'div',
      { class: 'detail__row' },
      h('span', {}, 'Total'),
      h('span', { class: 'card__price' }, formatPrice(view.total)),
    ),
  );
  if (view.lines.length > 0) {
    if (view.sendHref) {
      footer.append(
        h(
          'a',
          {
            class: 'btn btn--primary btn--block',
            href: view.sendHref,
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
  clearButton.addEventListener('click', () => handlers.onClear());
  footer.append(clearButton);

  root.append(header, list, footer);
}
