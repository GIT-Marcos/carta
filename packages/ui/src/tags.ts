import { h } from './dom';
import { createIcon } from './icons';
import type { IconSource } from './icons';

/* Tooltip de tags (WCAG 1.4.13: hoverable, focusable, dismissible).
   El hover lo resuelve el CSS (@media (hover: hover)) y el foco con
   :focus-visible; acá vive solo el estado touch (.tag--open por tap) y el
   cierre por Esc o clic fuera. Los listeners son por documento, no por card
   ni dialog: se conecta una sola vez (idempotente). Consumidores:
   render-catalog y product-detail. */
let tagTooltipsWired = false;

export function wireTagTooltips(): void {
  if (tagTooltipsWired) return;
  tagTooltipsWired = true;
  const closeAll = (): boolean => {
    let closed = false;
    document.querySelectorAll('.tag--open').forEach((tag) => {
      tag.classList.remove('tag--open');
      closed = true;
    });
    return closed;
  };
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    // El tooltip es informativo: el clic sobre él no abre ni cierra nada.
    if (event.target.closest('.tag__tip')) return;
    const tag = event.target.closest('.tag');
    if (!(tag instanceof HTMLElement)) {
      closeAll();
      return;
    }
    const open = tag.classList.contains('tag--open');
    closeAll();
    tag.classList.toggle('tag--open', !open);
  });
  document.addEventListener('keydown', (event) => {
    // Esc cierra el tooltip. Si cerró alguno se frena el default para que el
    // Esc no dispare también el cierre del dialog que lo contiene; sin
    // tooltip abierto el dialog cierra como siempre.
    if (event.key === 'Escape' && closeAll()) event.preventDefault();
  });
}

/* Tag interactivo con tooltip. La posición relative (CSS) lo deja sobre el
   overlay de la acción primaria: por eso puede ser botón dentro de la card.
   El nombre accesible vive en el span .visually-hidden y el tooltip es
   aria-hidden, para no duplicar el label en el árbol de accesibilidad. */
export function tagPill(className: string, icon: IconSource, label: string): HTMLButtonElement {
  const pill = h('button', { class: className, type: 'button' });
  pill.append(createIcon(icon));
  pill.append(h('span', { class: 'tag__tip', 'aria-hidden': 'true' }, label));
  pill.append(h('span', { class: 'visually-hidden' }, label));
  return pill;
}
