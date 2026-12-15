// Toggle de vista del catálogo (grilla ⇄ lista): modo CSS sobre el mismo DOM.
// El grupo vive en la fila de búsqueda (misma fila que búsqueda/filtros) y
// alterna el modificador .catalog--list sobre el contenedor .catalog: los
// re-render de filtros reconstruyen los resultados, no la clase.
// Preferencia efímera (brief §2): al recargar vuelve la grilla.
import { h } from './dom';
import { createIcon, layoutGrid, list } from './icons';

export interface CatalogViewController {
  element: HTMLElement;
}

export function mountCatalogViewToggle(
  catalogEl: HTMLElement,
): CatalogViewController | null {
  const row = catalogEl.querySelector<HTMLElement>('.catalog-filters__search');
  // Catálogo vacío: mountCatalogFilters no montó la barra; sin grilla no hay
  // vista que alternar (mismo criterio que mountCatalogIndex → null).
  if (!row) return null;

  let listActive = false;

  const gridButton = h(
    'button',
    { class: 'catalog-view__button', type: 'button', 'aria-pressed': 'true' },
    createIcon(layoutGrid),
    h('span', { class: 'visually-hidden' }, 'Grilla'),
  );
  const listButton = h(
    'button',
    { class: 'catalog-view__button', type: 'button', 'aria-pressed': 'false' },
    createIcon(list),
    h('span', { class: 'visually-hidden' }, 'Lista'),
  );
  const status = h('p', {
    class: 'catalog-view__status visually-hidden',
    role: 'status',
  });
  const group = h(
    'div',
    { class: 'catalog-view', role: 'group', 'aria-label': 'Cambiar vista' },
    gridButton,
    listButton,
    status,
  );

  function apply(next: boolean): void {
    if (next === listActive) return;
    // Anclaje de scroll: la primera card aún visible en el viewport conserva
    // su posición al re-flujar el resto (delta 0 en tope de página).
    const anchor = Array.from(catalogEl.querySelectorAll<HTMLElement>('.card'))
      .find((card) => card.getBoundingClientRect().bottom > 0);
    const anchorTop = anchor?.getBoundingClientRect().top ?? null;
    listActive = next;
    catalogEl.classList.toggle('catalog--list', next);
    if (anchor && anchorTop !== null) {
      window.scrollBy(0, anchor.getBoundingClientRect().top - anchorTop);
    }
    gridButton.setAttribute('aria-pressed', String(!next));
    listButton.setAttribute('aria-pressed', String(next));
    status.textContent = next ? 'Vista: lista' : 'Vista: grilla';
  }

  gridButton.addEventListener('click', () => apply(false));
  listButton.addEventListener('click', () => apply(true));

  row.append(group);
  return { element: group };
}
