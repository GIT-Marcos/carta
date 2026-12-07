import { h } from './ui';
import { createIcon, ellipsis, pencil, plus } from '@carta/ui/icons';
import type { IconSource } from '@carta/ui/icons';

export interface StatusDisplay {
  kind: 'published' | 'draft' | 'unavailable' | 'hidden';
  label: string;
  reasons: string[];
  warnings?: string[];
}

export type StatusKind = StatusDisplay['kind'];

// Única puerta para el color de estado: kind → state-badge--{kind} (tokens
// soft/strong de DESIGN.md §1). El texto va por llamada: el género depende
// del sustantivo (Oculto / Oculta).
export function stateBadge(kind: StatusKind, label: string): HTMLElement {
  return h('span', { class: `state-badge state-badge--${kind}` }, label);
}

export function statusContent(status: StatusDisplay): HTMLElement {
  const wrap = h('div', { class: 'table__status' });
  wrap.append(stateBadge(status.kind, status.label));
  // Un motivo por línea: sin concat de ' · ', el grid de .table__status apila
  // y cada motivo se lee y escanea solo.
  for (const reason of status.reasons) {
    wrap.append(h('span', { class: 'table__meta table__status-reason' }, reason));
  }
  for (const warning of status.warnings ?? []) {
    wrap.append(h('span', { class: 'table__meta table__status-warning' }, warning));
  }
  return wrap;
}

export interface TableActionItem {
  label: string;
  ariaLabel: string;
  icon?: IconSource;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
  onSelect: () => void;
}

let rowMenuBehaviorsInstalled = false;

// El toggle del summary corre como default action después del bubbling, así que
// el click que abre un menú no cierra a los otros (closest excluye al propio
// target). El panel es fixed: cualquier scroll o resize lo desancla → cerrarlo.
function installRowMenuBehaviors(): void {
  if (rowMenuBehaviorsInstalled) return;
  rowMenuBehaviorsInstalled = true;

  function closeOpenMenus(except?: Element): void {
    for (const open of document.querySelectorAll<HTMLDetailsElement>('details.row-menu[open]')) {
      if (open !== except) open.open = false;
    }
  }

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    closeOpenMenus(target.closest('details.row-menu') ?? undefined);
  });
  document.addEventListener('scroll', () => closeOpenMenus(), { capture: true, passive: true });
  window.addEventListener('resize', () => closeOpenMenus());
}

// El panel es medible recién con open === true. El toggle llega en una tarea en
// cola (no en el mismo tick del click): visibility:hidden en CSS evita el flash
// en la posición natural y el JS lo revela al terminar de anclar.
function placeRowMenu(list: HTMLElement, anchor: HTMLElement): void {
  const anchorRect = anchor.getBoundingClientRect();
  const listRect = list.getBoundingClientRect();
  // px ≈ --space-1 (0.25rem con root 16px).
  const gap = 4;
  const spaceBelow = window.innerHeight - anchorRect.bottom;
  const top =
    spaceBelow >= listRect.height + gap
      ? anchorRect.bottom + gap
      : Math.max(gap, anchorRect.top - listRect.height - gap);
  const left = Math.min(
    Math.max(anchorRect.right - listRect.width, gap),
    Math.max(gap, window.innerWidth - listRect.width - gap),
  );
  list.style.top = `${Math.round(top)}px`;
  list.style.left = `${Math.round(left)}px`;
  list.style.visibility = 'visible';
}

function resetRowMenu(list: HTMLElement): void {
  list.style.top = '';
  list.style.left = '';
  list.style.visibility = '';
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

  installRowMenuBehaviors();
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
  details.addEventListener('toggle', () => {
    if (details.open) {
      placeRowMenu(list, summary);
    } else {
      resetRowMenu(list);
    }
  });
  for (const item of options.items) {
    const button = h(
      'button',
      {
        class: `row-menu__item${item.danger ? ' row-menu__item--danger' : ''}`,
        type: 'button',
        'aria-label': item.ariaLabel,
        title: item.title,
        disabled: item.disabled,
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
  title: string,
  message: string,
  actionLabel: string,
  onAction: () => void,
): HTMLElement {
  const wrap = h('div', { class: 'empty-state' });
  wrap.append(h('h2', { class: 'empty-state__title' }, title));
  wrap.append(h('p', { class: 'empty-state__message' }, message));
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
