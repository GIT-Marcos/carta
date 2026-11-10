import { h } from './ui';
import { createIcon, ellipsis, pencil, plus } from '@carta/ui/icons';
import type { IconSource } from '@carta/ui/icons';

export interface StatusDisplay {
  kind: 'published' | 'draft' | 'unavailable' | 'hidden';
  label: string;
  reasons: string[];
  warnings?: string[];
}

export function statusContent(status: StatusDisplay): HTMLElement {
  const wrap = h('div', { class: 'table__status' });
  wrap.append(h('span', { class: `state-badge state-badge--${status.kind}` }, status.label));
  // Un motivo por línea: sin concat de ' · ', el grid de .table__status apila
  // y cada motivo se lee y escanea solo.
  for (const note of [...status.reasons, ...(status.warnings ?? [])]) {
    wrap.append(h('span', { class: 'table__meta' }, note));
  }
  return wrap;
}

export interface TableActionItem {
  label: string;
  ariaLabel: string;
  icon?: IconSource;
  danger?: boolean;
  onSelect: () => void;
}

let rowMenuDismissInstalled = false;

// El toggle del summary corre como default action después del bubbling, así que
// el click que abre un menú no cierra a los restantes con `closest`.
function installRowMenuDismiss(): void {
  if (rowMenuDismissInstalled) return;
  rowMenuDismissInstalled = true;
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const menu = target.closest('details.row-menu');
    for (const open of document.querySelectorAll<HTMLDetailsElement>('details.row-menu[open]')) {
      if (open !== menu) open.open = false;
    }
  });
}

export function tableActions(options: {
  entityName: string;
  onEdit: () => void;
  items: TableActionItem[];
}): HTMLElement {
  const wrap = h('div', { class: 'table__actions' });
  const edit = h(
    'button',
    { class: 'btn btn--link', type: 'button', 'aria-label': `Editar ${options.entityName}` },
    createIcon(pencil),
    h('span', {}, 'Editar'),
  );
  edit.addEventListener('click', options.onEdit);
  wrap.append(edit);

  if (options.items.length === 0) return wrap;

  installRowMenuDismiss();
  const details = h('details', { class: 'row-menu' });
  const summary = h(
    'summary',
    { class: 'row-menu__trigger', 'aria-label': `Más acciones para ${options.entityName}` },
    createIcon(ellipsis),
  );
  details.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && details.open) {
      event.stopPropagation();
      details.open = false;
      summary.focus();
    }
  });
  const list = h('div', { class: 'row-menu__list' });
  for (const item of options.items) {
    const button = h(
      'button',
      {
        class: `row-menu__item${item.danger ? ' row-menu__item--danger' : ''}`,
        type: 'button',
        'aria-label': item.ariaLabel,
      },
      ...(item.icon ? [createIcon(item.icon)] : []),
      h('span', {}, item.label),
    );
    button.addEventListener('click', () => {
      summary.focus();
      details.open = false;
      item.onSelect();
    });
    list.append(button);
  }
  details.append(summary, list);
  wrap.append(details);
  return wrap;
}

export function emptyState(
  message: string,
  actionLabel: string,
  onAction: () => void,
): HTMLElement {
  const wrap = h('div', { class: 'empty-state' });
  wrap.append(h('p', { class: 'empty' }, message));
  const action = h(
    'button',
    { class: 'btn btn--primary', type: 'button' },
    createIcon(plus),
    h('span', {}, actionLabel),
  );
  action.addEventListener('click', onAction);
  wrap.append(action);
  return wrap;
}
