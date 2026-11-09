import type { Business } from '@carta/core';
import { h } from './dom';
import { createIcon, atSign, mapPin } from './icons';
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
      const meta = h('section', { class: 'footer__meta' });
      meta.append(
        h(
          'a',
          {
            class: 'footer__meta-link',
            href: `https://instagram.com/${business.instagram}`,
            target: '_blank',
            rel: 'noopener',
          },
          createIcon(atSign),
          `@${business.instagram}`,
        ),
      );
      footer.append(meta);
    }
    if (business.address || business.locality) {
      const addressLines = [business.address, business.locality].filter(
        (line): line is string => Boolean(line),
      );
      const section = h('section', { class: 'footer__address' });
      section.append(h('h2', { class: 'footer__address-title' }, 'Dirección'));
      for (const line of addressLines) {
        section.append(h('p', { class: 'footer__address-line' }, line));
      }
      const query = [business.name, ...addressLines].join(', ');
      section.append(
        h(
          'a',
          {
            class: 'footer__address-link',
            href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
            target: '_blank',
            rel: 'noopener',
          },
          createIcon(mapPin),
          'Cómo llegar',
        ),
      );
      footer.append(section);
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
