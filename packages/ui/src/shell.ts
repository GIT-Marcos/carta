import type { Business } from '@pedidos/core';
import { h } from './dom';
import type { RenderOptions } from './render-catalog';

export interface ShellOptions extends RenderOptions {
  payments?: readonly string[];
}

// Contrato: opera sobre #store-name, #store-logo y #store-footer del sitio.
export function renderShell(business: Business, options: ShellOptions): void {
  const nameEl = document.getElementById('store-name');
  if (nameEl) nameEl.textContent = business.name;

  const logoEl = document.getElementById('store-logo');
  if (logoEl instanceof HTMLImageElement) {
    const url = options.imageUrl(business.logo_path);
    if (url) {
      logoEl.src = url;
      logoEl.alt = business.name;
      logoEl.hidden = false;
    } else {
      logoEl.hidden = true;
    }
  }

  const footer = document.getElementById('store-footer');
  if (footer) {
    footer.replaceChildren();
    if (business.instagram) {
      const link = document.createElement('a');
      link.href = `https://instagram.com/${business.instagram}`;
      link.textContent = `@${business.instagram}`;
      link.target = '_blank';
      link.rel = 'noopener';
      footer.append(link);
    }
    if (options.payments && options.payments.length > 0) {
      const section = h('section', { class: 'payments' });
      section.append(h('h2', { class: 'payments__title' }, 'Formas de pago'));
      const list = h('ul', { class: 'payments__list' });
      for (const item of options.payments) list.append(h('li', { class: 'payments__item' }, item));
      section.append(list);
      footer.append(section);
    }
  }

  document.title = business.name;
}
