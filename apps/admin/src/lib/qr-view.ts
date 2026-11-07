import { h, clear } from './ui';
import { generateQrArtifacts, loadQrLogo, svgBlob, triggerDownload } from './qr';
import type { QrArtifacts } from './qr';
import { generatePlacaArtifacts } from './qr-placa';
import type { PlacaArtifacts } from './qr-placa';
import { supabase } from './supabase';
import type { AppContext } from './types';
import { createIcon, download } from '@carta/ui/icons';

interface QrBusiness {
  name: string;
  slug: string;
  logo_path: string | null;
  site_url: string | null;
}

async function loadQrBusiness(ctx: AppContext): Promise<QrBusiness> {
  const fallback: QrBusiness = {
    name: ctx.business.name,
    slug: ctx.business.slug,
    logo_path: ctx.business.logo_path,
    site_url: ctx.business.site_url ?? null,
  };
  const { data, error } = await supabase
    .from('businesses')
    .select('name, slug, logo_path, site_url')
    .eq('id', ctx.business.id)
    .maybeSingle();
  if (error) {
    console.warn('[admin:qr-business]', error);
    return fallback;
  }
  return (data as QrBusiness | null) ?? fallback;
}

export async function mountQr(root: HTMLElement, ctx: AppContext): Promise<void> {
  clear(root);

  const header = h('div', { class: 'section__header' });
  header.append(h('h2', { class: 'section__title' }, 'QR del catálogo'));

  const business = await loadQrBusiness(ctx);
  const siteUrl = business.site_url;
  if (!siteUrl) {
    const empty = h(
      'div',
      { class: 'card' },
      h(
        'p',
        { class: 'empty' },
        'Tu negocio todavía no tiene URL de sitio configurada. Contacta al operador.',
      ),
    );
    root.append(header, empty);
    return;
  }

  const logo = await loadQrLogo(business.logo_path);

  let qr: QrArtifacts;
  let placa: PlacaArtifacts;
  try {
    [qr, placa] = await Promise.all([
      generateQrArtifacts(siteUrl, logo),
      generatePlacaArtifacts({ name: business.name, siteUrl, logo }),
    ]);
  } catch (error) {
    console.error('[admin:qr]', error);
    root.append(
      header,
      h(
        'div',
        { class: 'card' },
        h(
          'p',
          { class: 'form__error', role: 'alert' },
          'No pudimos generar el QR y la placa. Reintentá.',
        ),
      ),
    );
    return;
  }

  const picture = h('div', { class: 'qr__picture' });
  picture.setAttribute('role', 'img');
  picture.setAttribute('aria-label', `Placa con el QR del catálogo: ${siteUrl}`);
  picture.innerHTML = placa.svg;

  const downloadButton = (
    label: string,
    filename: string,
    getBlob: () => Blob | Promise<Blob>,
    primary = false,
  ): HTMLButtonElement => {
    const button = h(
      'button',
      { class: primary ? 'btn btn--primary' : 'btn btn--ghost', type: 'button' },
      createIcon(download),
      h('span', {}, label),
    );
    button.addEventListener('click', () => {
      void (async () => {
        triggerDownload(filename, await getBlob());
      })();
    });
    return button;
  };

  const placaSvgButton = downloadButton(
    'Descargar placa formato SVG',
    `qr-${business.slug}-placa.svg`,
    () => svgBlob(placa.svg),
    true,
  );
  const placaPngButton = downloadButton(
    'Descargar placa formato PNG',
    `qr-${business.slug}-placa.png`,
    async () => (await fetch(placa.pngDataUrl)).blob(),
  );
  const qrSvgButton = downloadButton('Descargar QR formato SVG', `qr-${business.slug}.svg`, () =>
    svgBlob(qr.svg),
  );
  const qrPngButton = downloadButton(
    'Descargar QR formato PNG',
    `qr-${business.slug}.png`,
    async () => (await fetch(qr.pngDataUrl)).blob(),
  );

  const status = h('p', { class: 'form__status', role: 'status' });
  const showLogoWarning = Boolean(business.logo_path) && logo === null;
  status.hidden = !showLogoWarning;

  const card = h(
    'div',
    { class: 'card qr' },
    picture,
    h(
      'div',
      { class: 'qr__group' },
      h('h3', { class: 'qr__group-label' }, 'Placa completa'),
      h('div', { class: 'qr__actions' }, placaSvgButton, placaPngButton),
      h('p', { class: 'qr__hint' }, 'SVG para imprenta · PNG para digital'),
    ),
    h(
      'div',
      { class: 'qr__group' },
      h('h3', { class: 'qr__group-label' }, 'Código QR solo'),
      h('div', { class: 'qr__actions' }, qrSvgButton, qrPngButton),
    ),
    status,
  );
  root.append(header, card);

  if (showLogoWarning) {
    status.textContent =
      'No se pudo cargar el logo del negocio. La placa y el QR se generaron sin logo.';
  }
}
