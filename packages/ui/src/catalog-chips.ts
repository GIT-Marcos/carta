import type { Catalog } from '@pedidos/core';
import { h } from './dom';

export function mountCatalogChips(catalog: Catalog): HTMLElement | null {
  if (catalog.categories.length === 0) return null;
  const nav = h('nav', { class: 'catalog-chips', 'aria-label': 'Categorías' });
  for (const entry of catalog.categories) {
    nav.append(
      h('a', { class: 'catalog-chips__chip', href: `#cat-${entry.category.id}` }, entry.category.name),
    );
  }
  return nav;
}
