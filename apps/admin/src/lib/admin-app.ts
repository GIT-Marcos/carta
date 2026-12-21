import { supabase } from './supabase';
import { signOut } from './auth';
import { h, message } from './ui';
import { mountCategories } from './categories';
import { mountProducts } from './products';
import { mountPromotions } from './promotions';
import { mountPrices } from './prices';
import { mountBusiness } from './business';
import { mountQr } from './qr-view';
import { mountAccount } from './account';
import { openSupportDialog } from './contact';
import { createIcon, externalLink, help, messageCircle, packageIcon, percent, qrCode, store, tags, user, wallet } from '@carta/ui/icons';
import type { IconSource } from '@carta/ui/icons';
import { supportEmailHref, supportWhatsAppHref } from '@/data/support';
import { classifyError, formatError } from './errors';
import type { AppContext, Business } from './types';

interface Section {
  id: string;
  label: string;
  icon: IconSource;
  mount: (root: HTMLElement, ctx: AppContext) => Promise<void>;
}

const sections: Section[] = [
  { id: 'categories', label: 'Categorías', icon: tags, mount: mountCategories },
  { id: 'products', label: 'Productos', icon: packageIcon, mount: mountProducts },
  { id: 'promotions', label: 'Promociones', icon: percent, mount: mountPromotions },
  { id: 'prices', label: 'Precios', icon: wallet, mount: mountPrices },
  { id: 'business', label: 'Negocio', icon: store, mount: mountBusiness },
  { id: 'qr', label: 'QR', icon: qrCode, mount: mountQr },
  { id: 'account', label: 'Cuenta', icon: user, mount: mountAccount },
];

async function resolveBusiness(): Promise<Business | null> {
  const { data: membership, error } = await supabase
    .from('business_memberships')
    .select('business_id')
    .maybeSingle();
  if (error) throw error;
  const businessId = membership?.business_id as number | undefined;
  if (!businessId) return null;

  const { data, error: businessError } = await supabase
    .from('businesses')
    .select('id, name, slug, whatsapp, instagram, logo_path, address, locality, delivery_fee, delivery_fee_enabled, site_url, panel_access_until, panel_access_enabled')
    .eq('id', businessId)
    .maybeSingle();
  if (businessError) throw businessError;
  return (data as Business | null) ?? null;
}

function renderNoBusiness(root: HTMLElement): void {
  root.replaceChildren(
    h('p', { class: 'empty' }, 'Tu usuario no está asociado a ningún negocio. Contactá al operador.'),
  );
}

function localTodayISO(): string {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateAr(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
}

function suspensionMessage(business: Business): string {
  const until = business.panel_access_until;
  return until && until <= localTodayISO()
    ? `El acceso al panel ha sido suspendido. El plazo venció el ${formatDateAr(until)}.`
    : 'El acceso al panel ha sido suspendido.';
}

function renderPanelSuspended(root: HTMLElement, business: Business): void {
  const nodes: Node[] = [h('p', { class: 'empty' }, suspensionMessage(business))];

  const whatsappHref = supportWhatsAppHref();
  const emailHref = supportEmailHref();
  if (whatsappHref || emailHref) {
    const links: (Node | string)[] = [];
    if (whatsappHref) {
      links.push(
        h(
          'a',
          {
            class: 'btn btn--link',
            href: whatsappHref,
            target: '_blank',
            rel: 'noopener noreferrer',
          },
          createIcon(externalLink),
          'WhatsApp',
        ),
      );
    }
    if (whatsappHref && emailHref) links.push(' o ');
    if (emailHref) {
      links.push(h('a', { class: 'btn btn--link', href: emailHref }, 'email'));
    }
    nodes.push(
      h('p', { class: 'empty' }, 'Para renovar el acceso, contacte al soporte por ', ...links, '.'),
    );
  }

  nodes.push(
    h('p', { class: 'empty' }, '¿Dudas de uso? Consultá la ', h('a', { class: 'btn btn--link', href: '/ayuda/' }, 'ayuda'), '.'),
  );

  root.replaceChildren(...nodes);
}

interface DirtyState {
  dirty: boolean;
}

// El logout vive acá (no en index.astro) para poder neutralizar el guard de
// beforeunload antes de revocar la sesión: si el guard disparara después,
// cancelar el prompt dejaría al usuario en el panel sin sesión.
function wireLogout(state: DirtyState): void {
  const logoutBtn = document.getElementById('logout-btn');
  if (!logoutBtn) return;

  logoutBtn.addEventListener('click', () => {
    if (
      !window.confirm(
        state.dirty ? 'Tenés cambios sin guardar. ¿Cerrar sesión igual?' : '¿Cerrar sesión?',
      )
    )
      return;
    const wasDirty = state.dirty;
    state.dirty = false;
    void signOut().catch(() => {
      state.dirty = wasDirty;
    });
  });
}

function renderShell(root: HTMLElement, business: Business, dirtyState: DirtyState, userEmail: string): void {
  const navLabel = h('div', { class: 'app-shell__nav-label' }, 'Navegación');
  let activeId: string | null = null;
  const ctx: AppContext = {
    business,
    updateBusinessName: (name) => {
      const subtitle = document.getElementById('business-name');
      if (subtitle) subtitle.textContent = name;
    },
    setDirty: (value) => {
      dirtyState.dirty = value;
    },
    goto: (view) => void activate(view),
  };
  const buttons = new Map<string, HTMLButtonElement>();
  const content = h('section', { class: 'section', id: 'section-root' });
  let nextEpoch = 0;

  function activate(id: string): void {
    if (activeId === id) return;
    const section = sections.find((s) => s.id === id);
    if (!section) return;
    if (dirtyState.dirty && !window.confirm('Tenés cambios sin guardar. ¿Salir igual?')) return;
    dirtyState.dirty = false;
    activeId = id;
    for (const [key, button] of buttons) {
      button.classList.toggle('nav__item--active', key === id);
      if (key === id) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    const activeButton = buttons.get(id);
    if (activeButton) ensureNavItemVisible(activeButton);
    const epoch = ++nextEpoch;
    const sectionRoot = h('div', {});
    sectionRoot.append(h('p', { class: 'empty' }, 'Cargando…'));
    if (epoch === nextEpoch) {
      content.replaceChildren(sectionRoot);
    }
    void section.mount(sectionRoot, ctx);
  }

  window.addEventListener('beforeunload', (event) => {
    if (!dirtyState.dirty) return;
    event.preventDefault();
    event.returnValue = '';
  });

  const nav = h('nav', { class: 'nav' });
  for (const section of sections) {
    const button = h(
      'button',
      { class: 'nav__item', type: 'button' },
      createIcon(section.icon),
      h('span', {}, section.label),
    );
    button.addEventListener('click', () => activate(section.id));
    buttons.set(section.id, button);
    nav.append(button);
  }

  // La ayuda vive en una página aparte (/ayuda/), no es una sección del
  // panel: se abre en otra pestaña para no perder la vista ni el guard de
  // cambios sin guardar.
  nav.append(
    h(
      'a',
      { class: 'nav__item', href: '/ayuda/', target: '_blank', rel: 'noopener' },
      createIcon(help),
      h('span', {}, 'Ayuda'),
    ),
  );

  const activeSectionLabel = (): string => sections.find((s) => s.id === activeId)?.label ?? 'Sin sección';
  const supportButton = h(
    'button',
    { class: 'nav__item', type: 'button' },
    createIcon(messageCircle),
    h('span', {}, 'Soporte'),
  );
  supportButton.addEventListener('click', () => {
    openSupportDialog({
      businessName: business.name,
      businessSlug: business.slug,
      userEmail,
      sectionLabel: activeSectionLabel(),
      trigger: supportButton,
    });
  });
  nav.append(supportButton);

  function updateNavHint(): void {
    const atStart = nav.scrollLeft <= 1;
    const atEnd = nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 1;
    nav.toggleAttribute('data-more-left', !atStart);
    nav.toggleAttribute('data-more-right', !atEnd);
  }

  function ensureNavItemVisible(button: HTMLButtonElement): void {
    if (!window.matchMedia('(max-width: 48rem)').matches) return;
    const navRect = nav.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    if (buttonRect.left >= navRect.left && buttonRect.right <= navRect.right) return;
    nav.scrollLeft += buttonRect.left - navRect.left - (navRect.width - buttonRect.width) / 2;
    updateNavHint();
  }

  nav.addEventListener('scroll', updateNavHint, { passive: true });
  window.addEventListener('resize', updateNavHint);

  const sidebar = h('aside', { class: 'app-shell__sidebar' }, navLabel, nav);
  const shell = h('div', { class: 'app-shell' }, sidebar, content);
  root.replaceChildren(shell);

  activate(sections[0].id);
  updateNavHint();
}

export async function bootstrapAdmin(root: HTMLElement, userEmail: string): Promise<Business | null> {
  const dirtyState: DirtyState = { dirty: false };
  wireLogout(dirtyState);

  try {
    const business = await resolveBusiness();
    if (!business) {
      renderNoBusiness(root);
      return null;
    }
    if (!business.panel_access_enabled) {
      renderPanelSuspended(root, business);
      return business;
    }
    renderShell(root, business, dirtyState, userEmail);
    return business;
  } catch (error) {
    console.error('[admin:bootstrap]', error);
    if (classifyError(error).kind === 'session') {
      window.location.assign('/login');
      return null;
    }
    root.replaceChildren(message('error', formatError(error)));
    return null;
  }
}
