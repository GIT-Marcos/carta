import type { ImageEntity } from './images';
import { createIcon, arrowDown, arrowUp, x } from '@carta/ui/icons';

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

export interface TableColumn {
  label: string;
  className?: string;
  align?: 'start' | 'end';
}

export interface TableCell {
  content: Node | string;
  className?: string;
  /** Id de entidad para marcar la fila (data-row-id) y re-enfocarla tras re-render. */
  rowId?: number;
}

export interface TableOptions {
  caption: string;
  columns: TableColumn[];
  rows: TableCell[][];
  rowHeader?: boolean;
}

function cellClass(column: TableColumn | undefined, cell?: TableCell): string | undefined {
  const classes = [
    column?.className,
    cell?.className,
    column?.align === 'end' ? 'table__cell--numeric' : undefined,
  ].filter((value): value is string => Boolean(value));
  return classes.length > 0 ? classes.join(' ') : undefined;
}

export function createTable(options: TableOptions): HTMLTableElement;
export function createTable(headers: string[], rows: HTMLElement[][]): HTMLTableElement;
export function createTable(
  optionsOrHeaders: TableOptions | string[],
  legacyRows?: HTMLElement[][],
): HTMLTableElement {
  const table = h('table', { class: 'table' });

  const thead = h('thead');
  const headRow = h('tr');
  thead.append(headRow);
  const tbody = h('tbody');

  if (Array.isArray(optionsOrHeaders)) {
    for (const label of optionsOrHeaders) {
      headRow.append(h('th', { scope: 'col' }, label));
    }
    for (const cells of legacyRows ?? []) {
      const tr = h('tr');
      for (const cell of cells) tr.append(cell);
      tbody.append(tr);
    }
    table.append(thead, tbody);
    return table;
  }

  const { caption, columns, rows, rowHeader } = optionsOrHeaders;
  table.append(h('caption', { class: 'visually-hidden' }, caption));
  for (const column of columns) {
    headRow.append(h('th', { scope: 'col', class: cellClass(column) }, column.label));
  }
  for (const cells of rows) {
    const tr = h('tr');
    const rowId = cells.find((cell) => cell.rowId != null)?.rowId;
    if (rowId != null) tr.setAttribute('data-row-id', String(rowId));
    cells.forEach((cell, index) => {
      const isRowHeader = rowHeader === true && index === 0;
      tr.append(
        h(
          isRowHeader ? 'th' : 'td',
          { scope: isRowHeader ? 'row' : undefined, class: cellClass(columns[index], cell) },
          cell.content,
        ),
      );
    });
    tbody.append(tr);
  }

  table.append(thead, tbody);
  return table;
}

export function showFormDialog(title: string, form: HTMLFormElement): HTMLDialogElement {
  const dialog = h('dialog', { class: 'modal' });
  const heading = h('h2', { class: 'modal__title' }, title);
  const close = h(
    'button',
    { class: 'btn btn--link modal__close', type: 'button' },
    createIcon(x),
    h('span', {}, 'Cerrar'),
  );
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
      'data-move': 'up',
    },
    createIcon(arrowUp),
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
      'data-move': 'down',
    },
    createIcon(arrowDown),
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
