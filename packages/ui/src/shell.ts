import type { Business } from '@pedidos/core';
import type { RenderOptions } from './render-catalog';

// Contrato: opera sobre #store-name, #store-logo y #store-footer del sitio.
export function renderShell(business: Business, options: RenderOptions): void {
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
  }

  document.title = business.name;
}
