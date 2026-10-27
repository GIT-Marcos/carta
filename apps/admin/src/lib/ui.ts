import type { ImageEntity } from './images';

export type Attrs = Record<string, string | number | boolean | null | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Attrs | null,
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') el.className = String(value);
      else if (value === true) el.setAttribute(key, '');
      else el.setAttribute(key, String(value));
    }
  }
  el.append(...children);
  return el;
}

export function clear(el: HTMLElement): void {
  el.replaceChildren();
}

export function confirmDelete(message: string): boolean {
  return window.confirm(message);
}

export function createTable(headers: string[], rows: HTMLElement[][]): HTMLTableElement {
  const table = h('table', { class: 'table' });

  const thead = h('thead');
  const headRow = h('tr');
  for (const label of headers) {
    headRow.append(h('th', { scope: 'col' }, label));
  }
  thead.append(headRow);

  const tbody = h('tbody');
  for (const cells of rows) {
    const tr = h('tr');
    for (const cell of cells) tr.append(cell);
    tbody.append(tr);
  }

  table.append(thead, tbody);
  return table;
}

export function showFormDialog(title: string, form: HTMLFormElement): HTMLDialogElement {
  const dialog = h('dialog', { class: 'modal' });
  const heading = h('h2', { class: 'modal__title' }, title);
  const close = h('button', { class: 'btn btn--link modal__close', type: 'button' }, 'Cerrar');
  close.addEventListener('click', () => dialog.close());
  dialog.append(heading, close, form);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

export function reorderCell(options: {
  label: string;
  isFirst: boolean;
  isLast: boolean;
  onMove: (delta: -1 | 1) => void;
}): HTMLElement {
  const wrap = h('div', { class: 'order-actions' });

  const up = h(
    'button',
    {
      class: 'btn btn--link',
      type: 'button',
      'aria-label': `Subir ${options.label}`,
      title: 'Subir',
    },
    '↑',
  );
  up.disabled = options.isFirst;
  up.addEventListener('click', () => options.onMove(-1));

  const down = h(
    'button',
    {
      class: 'btn btn--link',
      type: 'button',
      'aria-label': `Bajar ${options.label}`,
      title: 'Bajar',
    },
    '↓',
  );
  down.disabled = options.isLast;
  down.addEventListener('click', () => options.onMove(1));

  wrap.append(up, down);
  return wrap;
}

export function imageField(
  entity: ImageEntity,
  entityId: number,
  businessId: number,
  imagePath: string | null,
  name?: string,
): HTMLElement {
  const field = document.createElement('image-field');
  field.setAttribute('entity', entity);
  field.setAttribute('entity-id', String(entityId));
  field.setAttribute('business-id', String(businessId));
  if (imagePath) field.setAttribute('image-path', imagePath);
  if (name) field.setAttribute('name', name);
  return field;
}
