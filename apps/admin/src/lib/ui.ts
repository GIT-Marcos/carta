import type { ImageEntity } from './images';
import { createIcon, alert, arrowDown, arrowUp, check, info, x } from '@carta/ui/icons';
import type { IconSource } from '@carta/ui/icons';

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

export type MessageKind = 'error' | 'warning' | 'success' | 'info';

const MESSAGE_ICONS: Record<MessageKind, IconSource> = {
  error: alert,
  warning: alert,
  success: check,
  info: info,
};

/* Mensaje canónico: ícono + texto, fondo tintado y rol por severidad
   (error → alert; warning/success/info → status). El texto vive en
   .message__text para poder actualizarlo sin destruir el ícono
   (live region pre-montada). */
export function message(kind: MessageKind, text = ''): HTMLDivElement {
  return h(
    'div',
    { class: `message message--${kind}`, role: kind === 'error' ? 'alert' : 'status' },
    h('span', { class: 'message__icon' }, createIcon(MESSAGE_ICONS[kind])),
    h('span', { class: 'message__text' }, text),
  );
}

/* Reveal del mensaje pre-montado: actualiza el texto sin tocar el ícono.
   Fallback al propio box (patrón del helper de los .astro) para elementos
   sin .message__text. */
export function showMessage(box: HTMLElement, text: string): void {
  const textEl = box.querySelector('.message__text') ?? box;
  textEl.textContent = text;
  box.hidden = false;
}

export interface ColumnHint {
  /** Nombre accesible del botón de ayuda. */
  label: string;
  /** Líneas de la leyenda (una por <p>). */
  lines: string[];
}

export interface TableColumn {
  label: string;
  className?: string;
  align?: 'start' | 'center' | 'end';
  hint?: ColumnHint;
}

export interface TableCell {
  content: Node | string;
  className?: string;
  /** Id de entidad para marcar la fila (data-row-id) y re-enfocarla tras re-render. */
  rowId?: number;
  /** Clase de la fila (tr) completa — p.ej. límite de grupo de categoría. */
  rowClass?: string;
  /** Span horizontal (fila de edición in-place de presentaciones). */
  colspan?: number;
}

export interface TableOptions {
  caption: string;
  columns: TableColumn[];
  rows: TableCell[][];
  rowHeader?: boolean;
  /** Clase extra de la tabla (p.ej. table--presentations para anchos). */
  tableClass?: string;
}

// Una celda colspan (fila de edición in-place) atraviesa columnas: no hereda
// la clase ni la alineación de la columna donde empieza.
function cellClass(column: TableColumn | undefined, cell?: TableCell): string | undefined {
  const inColumn = cell?.colspan == null;
  const classes = [
    inColumn ? column?.className : undefined,
    cell?.className,
    inColumn && column?.align === 'center' ? 'table__cell--center' : undefined,
    inColumn && column?.align === 'end' ? 'table__cell--numeric' : undefined,
  ].filter((value): value is string => Boolean(value));
  return classes.length > 0 ? classes.join(' ') : undefined;
}

let columnHintSequence = 0;

// Leyenda de ayuda en un popover nativo: el click/tap la abre y cierra (light
// dismiss y Escape del UA, top-layer sin z-index), el hover la abre solo en
// pointer fino, y el anclaje al botón es CSS (@supports position-area con
// fallback centrado del UA) — sin posicionamiento por JS.
export function columnHint(hint: ColumnHint): DocumentFragment {
  const fragment = document.createDocumentFragment();
  // Sin Popover API el popover no existe y el botón queda inerte: sin ayuda.
  if (!('showPopover' in HTMLElement.prototype)) return fragment;

  const index = ++columnHintSequence;
  const id = `column-hint-${index}`;
  const anchorName = `--column-hint-${index}`;

  const button = h(
    'button',
    {
      class: 'column-hint__button',
      type: 'button',
      'aria-label': hint.label,
      'aria-describedby': id,
      'aria-expanded': 'false',
    },
    createIcon(info),
  );
  button.style.setProperty('anchor-name', anchorName);

  const legend = h('div', { popover: 'auto', id, class: 'column-hint__legend' });
  legend.style.setProperty('position-anchor', anchorName);
  for (const line of hint.lines) legend.append(h('p', {}, line));

  const isOpen = () => legend.matches(':popover-open');
  const show = () => {
    if (!isOpen()) legend.showPopover();
  };
  const hide = () => {
    if (isOpen()) legend.hidePopover();
  };
  let hoverOpen = false;
  if (matchMedia('(pointer: fine)').matches) {
    button.addEventListener('pointerenter', () => {
      hoverOpen = true;
      show();
    });
    button.addEventListener('pointerleave', () => {
      hoverOpen = false;
      hide();
    });
  }
  button.addEventListener('click', (event) => {
    if (hoverOpen) {
      // El click no anula la apertura por hover: se cierra al salir del hover,
      // con click-afuera (light dismiss) o con Escape.
      event.preventDefault();
      return;
    }
    if (isOpen()) hide();
    else show();
  });
  legend.addEventListener('toggle', () => {
    button.setAttribute('aria-expanded', String(isOpen()));
  });

  fragment.append(button, legend);
  return fragment;
}

export function createTable(options: TableOptions): DocumentFragment {
  const table = h('table', { class: options.tableClass ? `table ${options.tableClass}` : 'table' });

  const thead = h('thead');
  const headRow = h('tr');
  thead.append(headRow);
  const tbody = h('tbody');

  table.append(h('caption', { class: 'visually-hidden' }, options.caption));
  for (const column of options.columns) {
    const th = h('th', { scope: 'col', class: cellClass(column) });
    th.append(column.label);
    if (column.hint) th.append(columnHint(column.hint));
    headRow.append(th);
  }
  for (const cells of options.rows) {
    const tr = h('tr');
    const rowId = cells.find((cell) => cell.rowId != null)?.rowId;
    if (rowId != null) tr.setAttribute('data-row-id', String(rowId));
    const rowClass = cells.find((cell) => cell.rowClass != null)?.rowClass;
    if (rowClass) tr.className = rowClass;
    cells.forEach((cell, index) => {
      // La celda colspan de la fila de edición no es header de fila.
      const isRowHeader = options.rowHeader === true && index === 0 && cell.colspan == null;
      const label = options.columns[index]?.label;
      tr.append(
        h(
          isRowHeader ? 'th' : 'td',
          {
            scope: isRowHeader ? 'row' : undefined,
            class: cellClass(options.columns[index], cell),
            colspan: cell.colspan,
            'data-label': !isRowHeader && cell.colspan == null ? label : undefined,
          },
          cell.content,
        ),
      );
    });
    tbody.append(tr);
  }

  table.append(thead, tbody);

  const fragment = document.createDocumentFragment();
  const hints = options.columns.flatMap((column) => (column.hint ? [column.hint] : []));
  if (hints.length > 0) {
    const details = h('details', { class: 'table-hints' });
    details.append(h('summary', {}, 'Qué significan los estados'));
    for (const hint of hints) {
      details.append(h('p', { class: 'table-hints__title' }, hint.label));
      for (const line of hint.lines) details.append(h('p', {}, line));
    }
    fragment.append(details);
  }
  fragment.append(table);
  return fragment;
}

export interface FormDialogOptions {
  /** true si el form del modal tiene cambios sin guardar: X y Esc piden
      confirm antes de cerrar. Omitir en modales sin datos (soporte,
      copiar horarios, duplicar) para no cambiar su comportamiento. */
  isDirty?: () => boolean;
}

export function showFormDialog(
  title: string,
  form: HTMLFormElement,
  options?: FormDialogOptions,
): HTMLDialogElement {
  const dialog = h('dialog', { class: 'modal' });
  const heading = h('h2', { class: 'modal__title' }, title);
  const askDiscard = (): boolean =>
    (options?.isDirty?.() ?? false) && !window.confirm('¿Descartar los cambios?');
  const close = h(
    'button',
    { class: 'btn btn--link modal__close', type: 'button' },
    createIcon(x),
    h('span', {}, 'Cerrar'),
  );
  close.addEventListener('click', () => {
    if (askDiscard()) return;
    dialog.close();
  });
  const header = h('div', { class: 'modal__header' }, heading, close);
  dialog.append(header, form);
  // Esc (y cualquier cierre iniciado por el navegador) dispara `cancel`:
  // si hay cambios y el usuario elige quedarse, se cancela el cierre.
  dialog.addEventListener('cancel', (event) => {
    if (askDiscard()) event.preventDefault();
  });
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
