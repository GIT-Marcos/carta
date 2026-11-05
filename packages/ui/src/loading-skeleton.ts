import { h } from './dom';

const SKELETON_CARD_COUNT = 6;

export function renderCatalogSkeleton(
  root: HTMLElement,
  cardCount: number = SKELETON_CARD_COUNT,
): void {
  const grid = h('div', { class: 'catalog-skeleton', 'aria-hidden': 'true' });
  for (let i = 0; i < cardCount; i += 1) {
    grid.append(
      h('div', { class: 'catalog-skeleton__card' }, h('div', { class: 'catalog-skeleton__image' })),
    );
  }
  root.append(grid);
}

export function clearCatalogSkeleton(root: HTMLElement): void {
  root.querySelector('.catalog-skeleton')?.remove();
}
