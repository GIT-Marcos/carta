import { h, clear } from './ui';
import { generateQrArtifacts, svgBlob, triggerDownload } from './qr';
import type { AppContext } from './types';

export async function mountQr(root: HTMLElement, ctx: AppContext): Promise<void> {
  clear(root);

  const header = h('div', { class: 'section__header' });
  header.append(h('h2', { class: 'section__title' }, 'QR del catálogo'));

  const siteUrl = ctx.business.site_url;
  if (!siteUrl) {
    const empty = h(
      'div',
      { class: 'card' },
      h(
        'p',
        { class: 'empty' },
        'Tu negocio todavía no tiene URL de sitio configurada. Pedile al operador que la fije con:',
      ),
      h(
        'code',
        { class: 'qr__cmd' },
        `npm run ops -- update-business --slug ${ctx.business.slug} --site-url https://tu-dominio`,
      ),
    );
    root.append(header, empty);
    return;
  }

  const { svg, pngDataUrl } = await generateQrArtifacts(siteUrl);

  const picture = h('div', { class: 'qr__picture', title: 'QR del catálogo' });
  picture.setAttribute('role', 'img');
  picture.setAttribute('aria-label', `QR del catálogo: ${siteUrl}`);
  picture.innerHTML = svg;

  const svgButton = h('button', { class: 'btn btn--primary', type: 'button' }, 'Descargar SVG');
  svgButton.addEventListener('click', () => {
    triggerDownload(`qr-${ctx.business.slug}.svg`, svgBlob(svg));
  });
  const pngButton = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Descargar PNG');
  pngButton.addEventListener('click', () => {
    void (async () => {
      triggerDownload(`qr-${ctx.business.slug}.png`, await (await fetch(pngDataUrl)).blob());
    })();
  });

  const card = h(
    'div',
    { class: 'card qr' },
    h('p', { class: 'qr__name' }, ctx.business.name),
    picture,
    h('p', { class: 'qr__url' }, siteUrl),
    h('div', { class: 'qr__actions' }, svgButton, pngButton),
  );
  root.append(header, card);
}
