import { DELIVERY_FEE_LABEL, DELIVERY_OPTION_LABEL, PICKUP_OPTION_LABEL, formatPrice } from '@carta/core';
import type { DeliveryMode, ResolvedLine } from '@carta/core';
import { h, clear } from './dom';
import { cart, createIcon, minus, plus, trash, x } from './icons';

export interface CartDrawerDelivery {
  fee: number;
  mode: DeliveryMode;
}

export interface CartDrawerView {
  lines: ResolvedLine[];
  total: number;
  sendHref: string | null;
  notice: string | null;
  delivery: CartDrawerDelivery | null;
}

export interface CartDrawerHandlers {
  onSetQuantity: (index: number, quantity: number) => void;
  onRemove: (index: number) => void;
  onClear: () => void;
  onDeliveryModeChange: (mode: DeliveryMode) => void;
}

// Contrato: opera sobre #cart-count y #cart-status del sitio.
let lastCount: number | null = null;
const CLEAR_CONFIRM_MS = 5000;
let confirmClearTimer: ReturnType<typeof setTimeout> | null = null;

export function setCartCount(count: number): void {
  const el = document.getElementById('cart-count');
  if (el) {
    el.textContent = String(count);
    el.hidden = count === 0;
  }
  if (lastCount !== null && lastCount !== count) {
    const status = document.getElementById('cart-status');
    if (status) {
      status.textContent =
        count === 0 ? 'Carrito vacío' : `${count} ${count === 1 ? 'artículo' : 'artículos'} en el carrito`;
    }
  }
  lastCount = count;
}

function lineKey(line: ResolvedLine): string {
  return line.kind === 'presentation'
    ? `v:${line.id}:${line.options.map((option) => option.id).join(',')}`
    : `p:${line.id}`;
}

function patchCartDrawer(root: HTMLDialogElement, view: CartDrawerView): boolean {
  const rows = root.querySelectorAll<HTMLElement>('[data-cart-index]');
  if (rows.length !== view.lines.length) return false;

  view.lines.forEach((line, index) => {
    const row = rows[index];
    if (!row) return;

    const quantity = row.querySelector<HTMLElement>('[data-cart-quantity]');
    if (quantity) quantity.textContent = String(line.quantity);

    const price = row.querySelector<HTMLElement>('[data-cart-price]');
    if (price) price.textContent = `${formatPrice(line.price)} × ${line.quantity}`;

    const minus = row.querySelector<HTMLButtonElement>('[data-cart-action="minus"]');
    if (minus) {
      const hadFocus = document.activeElement === minus;
      minus.disabled = line.quantity <= 1;
      if (minus.disabled && hadFocus) {
        row.querySelector<HTMLButtonElement>('[data-cart-action="plus"]')?.focus();
      }
    }
  });

  const total = root.querySelector<HTMLElement>('[data-cart-total]');
  if (total) total.textContent = formatPrice(view.total);

  if (view.delivery && root.querySelector('[data-cart-mode]')) {
    const feeRow = root.querySelector<HTMLElement>('[data-cart-fee-row]');
    if (feeRow) feeRow.hidden = view.delivery.mode !== 'delivery';
    for (const value of ['pickup', 'delivery'] as const) {
      const radio = root.querySelector<HTMLInputElement>(`[data-cart-mode="${value}"]`);
      if (radio) radio.checked = view.delivery.mode === value;
    }
  }

  const send = root.querySelector<HTMLAnchorElement>('[data-cart-send]');
  if (send && view.sendHref) send.href = view.sendHref;

  return true;
}

export function renderCartDrawer(
  root: HTMLDialogElement,
  view: CartDrawerView,
  handlers: CartDrawerHandlers,
): void {
  const signature = view.lines.map(lineKey).join('|');
  if (signature !== '' && root.dataset.cartSignature === signature && patchCartDrawer(root, view)) {
    return;
  }

  const listBefore = root.querySelector<HTMLElement>('.drawer__items');
  const scrollTop = listBefore?.scrollTop ?? 0;
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const hadFocusInside = !!active && root.contains(active);
  const focusRow = active?.closest<HTMLElement>('[data-cart-index]');
  const focusIndex = focusRow ? Number(focusRow.dataset.cartIndex) : -1;
  const focusAction = active?.dataset.cartAction ?? null;

  clear(root);

  const header = h('div', { class: 'drawer__header' });
  header.append(
    h('strong', { class: 'drawer__title', id: 'cart-drawer-title' }, createIcon(cart), 'Carrito'),
  );
  const closeButton = h(
    'button',
    {
      class: 'btn btn--ghost drawer__close',
      type: 'button',
      'aria-label': 'Cerrar carrito',
      'data-cart-close': true,
    },
    createIcon(x),
  );
  closeButton.addEventListener('click', () => {
    root.close();
  });
  header.append(closeButton);

  const list = h('div', { class: 'drawer__items' });
  if (view.lines.length === 0) {
    list.append(h('p', { class: 'status' }, 'El carrito está vacío.'));
  }
  view.lines.forEach((line, index) => {
    const row = h('div', { class: 'cart-item', 'data-cart-index': index });

    const info = h('div', {});
    info.append(h('div', { class: 'cart-item__name' }, line.label));
    if (line.kind === 'presentation' && line.options.length > 0) {
      info.append(
        h('div', { class: 'cart-item__options' }, line.options.map((option) => option.name).join(', ')),
      );
    }
    info.append(
      h(
        'div',
        { class: 'cart-item__price', 'data-cart-price': true },
        `${formatPrice(line.price)} × ${line.quantity}`,
      ),
    );

    const minusButton = h(
      'button',
      {
        class: 'stepper__button',
        type: 'button',
        'aria-label': 'Restar',
        'data-cart-action': 'minus',
        disabled: line.quantity <= 1,
      },
      createIcon(minus),
    );
    const quantity = h('span', { 'data-cart-quantity': true }, String(line.quantity));
    const currentQuantity = (): number => {
      const value = Number(quantity.textContent);
      return Number.isInteger(value) && value > 0 ? value : line.quantity;
    };
    minusButton.addEventListener('click', () => {
      const value = currentQuantity();
      if (value > 1) handlers.onSetQuantity(index, value - 1);
    });
    const plusButton = h(
      'button',
      {
        class: 'stepper__button',
        type: 'button',
        'aria-label': 'Sumar',
        'data-cart-action': 'plus',
      },
      createIcon(plus),
    );
    plusButton.addEventListener('click', () => handlers.onSetQuantity(index, currentQuantity() + 1));
    const stepper = h('div', { class: 'stepper' }, minusButton, quantity, plusButton);

    const removeButton = h(
      'button',
      { class: 'btn btn--ghost', type: 'button', 'data-cart-action': 'remove' },
      createIcon(trash),
      h('span', {}, 'Quitar'),
    );
    removeButton.addEventListener('click', () => handlers.onRemove(index));

    row.append(info, stepper, removeButton);
    list.append(row);
  });

  if (view.lines.length > 0 || view.notice) {
    const footer = h('div', { class: 'drawer__footer' });
    if (view.notice) {
      footer.append(h('p', { class: 'drawer__notice' }, view.notice));
    }
    if (view.lines.length > 0) {
      if (view.delivery) {
        const modeSelector = h('fieldset', { class: 'cart-mode' });
        modeSelector.append(h('legend', { class: 'cart-mode__legend' }, '¿Cómo lo recibís?'));
        for (const value of ['pickup', 'delivery'] as const) {
          const label = value === 'delivery' ? DELIVERY_OPTION_LABEL : PICKUP_OPTION_LABEL;
          const id = `cart-mode-${value}`;
          const radio = h('input', { type: 'radio', name: 'cart-mode', value, id, 'data-cart-mode': value });
          radio.checked = view.delivery.mode === value;
          radio.addEventListener('change', () => handlers.onDeliveryModeChange(value));
          modeSelector.append(h('div', { class: 'cart-mode__option' }, radio, h('label', { for: id }, label)));
        }
        footer.append(modeSelector);
        const feeRow = h(
          'div',
          { class: 'detail__row', 'data-cart-fee-row': true },
          h('span', {}, DELIVERY_FEE_LABEL),
          h('span', { class: 'price' }, `+${formatPrice(view.delivery.fee)}`),
        );
        feeRow.hidden = view.delivery.mode !== 'delivery';
        footer.append(feeRow);
      }
      footer.append(
        h(
          'div',
          { class: 'detail__row detail__row--total' },
          h('span', {}, 'Total'),
          h('span', { class: 'price', 'data-cart-total': true }, formatPrice(view.total)),
        ),
      );
      if (view.sendHref) {
        footer.append(
          h(
            'a',
            {
              class: 'btn btn--primary btn--block',
              href: view.sendHref,
              target: '_blank',
              rel: 'noopener',
              'data-cart-send': true,
            },
            'Enviar por WhatsApp',
          ),
        );
      } else {
        footer.append(h('p', { class: 'drawer__notice' }, 'El negocio no tiene WhatsApp configurado.'));
      }
      const clearButton = h(
        'button',
        { class: 'btn btn--ghost btn--block', type: 'button' },
        'Vaciar carrito',
      );
      clearButton.addEventListener('click', () => {
        if (clearButton.dataset.clearArmed === 'true') {
          if (confirmClearTimer !== null) clearTimeout(confirmClearTimer);
          confirmClearTimer = null;
          handlers.onClear();
          return;
        }
        clearButton.dataset.clearArmed = 'true';
        clearButton.textContent = '¿Vaciar?';
        if (confirmClearTimer !== null) clearTimeout(confirmClearTimer);
        confirmClearTimer = setTimeout(() => {
          confirmClearTimer = null;
          if (clearButton.isConnected) {
            delete clearButton.dataset.clearArmed;
            clearButton.textContent = 'Vaciar carrito';
          }
        }, CLEAR_CONFIRM_MS);
      });
      footer.append(clearButton);
    }
    root.append(header, list, footer);
  } else {
    root.append(header, list);
  }

  root.dataset.cartSignature = signature;

  const listAfter = root.querySelector<HTMLElement>('.drawer__items');
  if (listAfter) listAfter.scrollTop = scrollTop;

  if (hadFocusInside) {
    const maxIndex = view.lines.length - 1;
    let target: HTMLElement | null = null;
    if (focusAction && focusIndex >= 0 && maxIndex >= 0) {
      const targetIndex = Math.min(focusIndex, maxIndex);
      const candidate = root.querySelector<HTMLElement>(
        `[data-cart-index="${targetIndex}"] [data-cart-action="${focusAction}"]`,
      );
      if (candidate instanceof HTMLButtonElement && candidate.disabled) target = null;
      else target = candidate;
    }
    if (!target) target = root.querySelector<HTMLElement>('[data-cart-close]');
    target?.focus();
  }
}
