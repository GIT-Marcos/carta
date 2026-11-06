import type { CatalogSectionRef } from './render-catalog';
import { h } from './dom';

export interface CatalogIndexController {
  element: HTMLElement;
  setVisible(visible: boolean): void;
  scrollToInitialHash(): void;
}

export function mountCatalogIndex(
  sections: readonly CatalogSectionRef[],
): CatalogIndexController | null {
  if (sections.length === 0) return null;
  const nav = h('nav', { class: 'catalog-index', 'aria-label': 'Secciones del menú' });
  const list = h('ul', { class: 'catalog-index__list' });
  const tabs: HTMLAnchorElement[] = [];
  for (const section of sections) {
    const tab = h(
      'a',
      { class: 'catalog-index__tab', href: `#${section.id}` },
      section.title,
    );
    tabs.push(tab);
    list.append(h('li', { class: 'catalog-index__item' }, tab));
  }
  nav.append(list);
  tabs[0].setAttribute('aria-current', 'true');

  const ACTIVE_OFFSET_EPSILON = 1;
  const INTERACTION_GUARD_MS = 700;
  let activeIndex = 0;
  let visible = true;
  let userScrolling = false;
  let frame = 0;
  let guardTimer = 0;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function centerTab(tab: HTMLAnchorElement): void {
    const navRect = nav.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const left =
      nav.scrollLeft +
      (tabRect.left - navRect.left) -
      (nav.clientWidth - tabRect.width) / 2;
    const max = nav.scrollWidth - nav.clientWidth;
    nav.scrollTo({
      left: Math.max(0, Math.min(left, max)),
      behavior: reducedMotion.matches ? 'auto' : 'smooth',
    });
  }

  function setActive(next: number): void {
    if (next === activeIndex) return;
    tabs[activeIndex].removeAttribute('aria-current');
    activeIndex = next;
    tabs[next].setAttribute('aria-current', 'true');
    if (!userScrolling) centerTab(tabs[next]);
  }

  function holdUserScrolling(): void {
    userScrolling = true;
    window.clearTimeout(guardTimer);
  }

  function releaseUserScrolling(): void {
    window.clearTimeout(guardTimer);
    guardTimer = window.setTimeout(() => {
      userScrolling = false;
    }, INTERACTION_GUARD_MS);
  }

  function resolveSections(): HTMLElement[] {
    const elements: HTMLElement[] = [];
    for (const section of sections) {
      const element = document.getElementById(section.id);
      if (element) elements.push(element);
    }
    return elements;
  }

  function updateActive(): void {
    if (!visible || !nav.isConnected) return;
    const elements = resolveSections();
    if (elements.length === 0) return;
    const offset = nav.getBoundingClientRect().bottom;
    let next = 0;
    for (let i = 0; i < elements.length; i += 1) {
      if (elements[i].getBoundingClientRect().top > offset + ACTIVE_OFFSET_EPSILON) break;
      next = i;
    }
    const scrollable = document.documentElement.scrollHeight > window.innerHeight + 2;
    const atBottom =
      scrollable &&
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    setActive(atBottom ? elements.length - 1 : next);
  }

  function scheduleUpdate(): void {
    if (frame !== 0) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      updateActive();
    });
  }

  function setVisible(next: boolean): void {
    if (visible === next) return;
    visible = next;
    nav.hidden = !next;
    if (!next) return;
    const previous = activeIndex;
    updateActive();
    if (!userScrolling && activeIndex === previous) centerTab(tabs[activeIndex]);
  }

  function scrollToInitialHash(): void {
    const hash = window.location.hash;
    if (hash.length <= 1) return;
    let id: string;
    try {
      id = decodeURIComponent(hash.slice(1));
    } catch {
      return;
    }
    if (!sections.some((section) => section.id === id)) return;
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
    updateActive();
  }

  nav.addEventListener('pointerdown', holdUserScrolling, { passive: true });
  window.addEventListener('pointerup', releaseUserScrolling, { passive: true });
  window.addEventListener('pointercancel', releaseUserScrolling, { passive: true });
  nav.addEventListener(
    'wheel',
    (event) => {
      if (!event.shiftKey && Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      holdUserScrolling();
      releaseUserScrolling();
    },
    { passive: true },
  );
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  queueMicrotask(() => {
    if (nav.isConnected) updateActive();
  });

  return { element: nav, setVisible, scrollToInitialHash };
}
