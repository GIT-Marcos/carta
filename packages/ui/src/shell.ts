import type { Business, BusinessHour } from '@carta/core';
import { whatsappUrl } from '@carta/core';
import { h } from './dom';
import { arrowUp, createIcon, instagram, mapPin, messageCircle, wallet, whatsapp } from './icons';
import type { RenderOptions } from './render-catalog';

export interface ShellOptions extends RenderOptions {
  payments?: readonly string[];
}

// Contrato: opera sobre #store-name, #store-logo, #intro-logo y #store-footer del sitio.
// Los dos logos reciben la misma URL y alt; los nodos ausentes se ignoran.
// Además crea/actualiza .whatsapp-fab en <body> (solo si business.whatsapp),
// .scroll-top en <body> (volver arriba, umbral ~1.5vh) y alterna
// .footer--with-fab en #store-footer.
// El footer es full-bleed (banda); .footer__inner centra las columnas en el
// spine del catálogo (--catalog-max). Horarios se inyecta luego por renderHours.
export function renderShell(business: Business, options: ShellOptions): void {
  const nameEl = document.getElementById('store-name');
  if (nameEl) nameEl.textContent = business.name;

  const logoUrl = options.imageUrl(business.logo_path);
  const logoEls = document.querySelectorAll('#store-logo, #intro-logo');
  for (const logoEl of logoEls) {
    if (logoEl instanceof HTMLImageElement) {
      if (logoUrl) {
        logoEl.src = logoUrl;
        logoEl.alt = business.name;
        logoEl.hidden = false;
      } else {
        logoEl.hidden = true;
      }
    }
  }

  const footer = document.getElementById('store-footer');
  if (footer) {
    footer.replaceChildren();
    const inner = h('div', { class: 'footer__inner' });
    inner.append(h('p', { class: 'footer__brand' }, business.name));
    if (business.address || business.locality) {
      const addressLines = [business.address, business.locality].filter(
        (line): line is string => Boolean(line),
      );
      const section = h('section', { class: 'footer__address' });
      section.append(h('h2', { class: 'footer__address-title' }, createIcon(mapPin), 'Dirección'));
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
      inner.append(section);
    }
    if (options.payments && options.payments.length > 0) {
      const section = h('section', { class: 'payments' });
      section.append(h('h2', { class: 'payments__title' }, createIcon(wallet), 'Formas de pago'));
      const list = h('ul', { class: 'payments__list' });
      for (const item of options.payments) list.append(h('li', { class: 'payments__item' }, item));
      section.append(list);
      inner.append(section);
    }
    const contactItems: HTMLElement[] = [];
    if (business.whatsapp) {
      // wa.me espera el número en dígitos, sin "+".
      contactItems.push(
        h(
          'li',
          { class: 'contact__item' },
          h(
            'a',
            {
              class: 'contact__link',
              href: `https://wa.me/${business.whatsapp.replace(/\D/g, '')}`,
              target: '_blank',
              rel: 'noopener',
            },
            createIcon(whatsapp),
            'WhatsApp',
          ),
        ),
      );
    }
    if (business.instagram) {
      contactItems.push(
        h(
          'li',
          { class: 'contact__item' },
          h(
            'a',
            {
              class: 'contact__link',
              href: `https://instagram.com/${business.instagram}`,
              target: '_blank',
              rel: 'noopener',
            },
            createIcon(instagram),
            `@${business.instagram}`,
          ),
        ),
      );
    }
    if (contactItems.length > 0) {
      const contact = h('section', { class: 'contact' });
      contact.append(h('h2', { class: 'contact__title' }, createIcon(messageCircle), 'Contacto'));
      const list = h('ul', { class: 'contact__list' });
      for (const item of contactItems) list.append(item);
      contact.append(list);
      inner.append(contact);
    }
    const year = new Date().getFullYear();
    const meta = h('p', { class: 'footer__meta' }, `© ${year} ${business.name} · Creado por `);
    meta.append(
      h(
        'a',
        {
          href: 'https://marcos-portfolio-dev.vercel.app/',
          target: '_blank',
          rel: 'noopener',
        },
        'Marcos',
      ),
    );
    inner.append(meta);
    footer.append(inner);
  }

  renderJsonLd(business);
  renderWhatsAppFab(business);
  renderScrollTopFab();
}

// Schema.org para SEO base: mismos datos que el footer (fuente única).
// Convención day_of_week: 0=domingo … 6=sábado (days.ts).
const SCHEMA_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function renderJsonLd(business: Business, hours?: BusinessHour[]): void {
  document.getElementById('store-jsonld')?.remove();
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: business.name,
    url: window.location.href,
  };
  if (business.address || business.locality) {
    data.address = {
      '@type': 'PostalAddress',
      ...(business.address ? { streetAddress: business.address } : {}),
      ...(business.locality ? { addressLocality: business.locality } : {}),
    };
  }
  if (business.instagram) {
    data.sameAs = [`https://instagram.com/${business.instagram}`];
  }
  if (business.whatsapp) {
    data.contactPoint = {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      telephone: business.whatsapp,
    };
  }
  if (hours && hours.length > 0) {
    data.openingHoursSpecification = hours.map((hour) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: `https://schema.org/${SCHEMA_DAYS[hour.day_of_week]}`,
      opens: hour.opens_at.slice(0, 5),
      closes: hour.closes_at.slice(0, 5),
    }));
  }
  const script = document.createElement('script');
  script.id = 'store-jsonld';
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(data);
  document.head.append(script);
}

function renderWhatsAppFab(business: Business): void {
  document.querySelector('.whatsapp-fab')?.remove();
  const footer = document.getElementById('store-footer');
  footer?.classList.remove('footer--with-fab');

  const phone = business.whatsapp;
  if (!phone) return;

  const message = `Hola, te escribo desde el catálogo de ${business.name}. Quisiera hacer una consulta.`;
  const fab = h(
    'a',
    {
      class: 'whatsapp-fab',
      href: whatsappUrl(phone, message),
      target: '_blank',
      rel: 'noopener',
      'aria-label': 'Consultanos por WhatsApp',
    },
    createIcon(whatsapp, { size: '1.75rem' }),
  );
  document.body.append(fab);
  footer?.classList.add('footer--with-fab');
}

// FAB "volver arriba": bottom-left (derecha ocupada por WhatsApp).
// Aparece tras ~1.5 viewports; hidden sale del tab order. Al activarse,
// scroll al top y foco a #store-name (VA.gov: focus cerca del top).
const SCROLL_TOP_THRESHOLD_VH = 1.5;

function renderScrollTopFab(): void {
  document.querySelector('.scroll-top')?.remove();

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const button = h(
    'button',
    {
      class: 'scroll-top',
      type: 'button',
      'aria-label': 'Volver arriba',
      hidden: true,
    },
    createIcon(arrowUp, { size: '1.5rem' }),
  );

  let frame = 0;
  function updateVisibility(): void {
    frame = 0;
    button.hidden = window.scrollY <= window.innerHeight * SCROLL_TOP_THRESHOLD_VH;
  }
  function scheduleUpdate(): void {
    if (frame !== 0) return;
    frame = requestAnimationFrame(updateVisibility);
  }

  button.addEventListener('click', () => {
    window.scrollTo({
      top: 0,
      behavior: reducedMotion.matches ? 'auto' : 'smooth',
    });
    const nameEl = document.getElementById('store-name');
    if (nameEl) {
      nameEl.setAttribute('tabindex', '-1');
      nameEl.focus({ preventScroll: true });
    }
  });

  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  document.body.append(button);
  updateVisibility();
}
