import { type Business } from '@pedidos/core';
import { imageUrl } from './images';

export function applyPalette(business: Business): void {
  document.documentElement.dataset.palette = business.palette_id || 'default';
}

export function renderShell(business: Business): void {
  const nameEl = document.getElementById('store-name');
  if (nameEl) nameEl.textContent = business.name;

  const logoEl = document.getElementById('store-logo');
  if (logoEl instanceof HTMLImageElement) {
    const url = imageUrl(business.logo_path);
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
