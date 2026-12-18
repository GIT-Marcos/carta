import { supportEmailHref, supportWhatsAppHref } from '@/data/support';
import { h, showFormDialog } from './ui';
import { labeledField, selectField, textareaInput } from './form';

const CONTACT_MESSAGE_MAX_LENGTH = 500;
const CONTACT_USER_AGENT_MAX_LENGTH = 200;

type ContactKind = 'problema' | 'sugerencia';

const CONTACT_KINDS: readonly { value: ContactKind; label: string }[] = [
  { value: 'problema', label: 'Problema' },
  { value: 'sugerencia', label: 'Sugerencia' },
];

interface ContactContext {
  businessName: string;
  businessSlug: string;
  userEmail: string;
  sectionLabel: string;
  now: Date;
  userAgent: string;
}

interface ContactPayload {
  message: string;
  subject: string;
  whatsappHref: string | null;
  emailHref: string | null;
}

export interface SupportDialogOptions {
  businessName: string;
  businessSlug: string;
  userEmail: string;
  sectionLabel: string;
  trigger: HTMLElement;
}

function formatLocalDateTime(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

function truncateUserAgent(ua: string): string {
  const trimmed = ua.trim();
  if (trimmed.length > CONTACT_USER_AGENT_MAX_LENGTH) {
    return `${trimmed.slice(0, CONTACT_USER_AGENT_MAX_LENGTH - 1)}…`;
  }
  return trimmed;
}

function buildContactPayload(kind: ContactKind, text: string, context: ContactContext): ContactPayload {
  const kindLabel = CONTACT_KINDS.find((item) => item.value === kind)?.label ?? kind;
  const subject = `[RapiCarta] ${kindLabel} — ${context.businessName}`;
  const message = [
    `Tipo: ${kindLabel}`,
    `Mensaje: ${text.trim()}`,
    '',
    'Contexto:',
    `Negocio: ${context.businessName} (${context.businessSlug})`,
    `Usuario: ${context.userEmail.trim() || 'No disponible'}`,
    `Sección: ${context.sectionLabel}`,
    `Fecha: ${formatLocalDateTime(context.now)}`,
    `Navegador: ${truncateUserAgent(context.userAgent)}`,
  ].join('\n');
  return {
    message,
    subject,
    whatsappHref: supportWhatsAppHref(message),
    emailHref: supportEmailHref(subject, message),
  };
}

export function openSupportDialog(options: SupportDialogOptions): void {
  const context: ContactContext = {
    businessName: options.businessName,
    businessSlug: options.businessSlug,
    userEmail: options.userEmail,
    sectionLabel: options.sectionLabel,
    now: new Date(),
    userAgent: navigator.userAgent,
  };

  const select = selectField('kind', [{ value: '', label: 'Elegí una opción' }, ...CONTACT_KINDS]);
  select.required = true;
  select.value = '';
  const kindField = labeledField('Tipo', select);

  const textarea = textareaInput('message', '', CONTACT_MESSAGE_MAX_LENGTH);
  textarea.required = true;
  const messageField = labeledField('Mensaje', textarea, 'Qué pasó o qué te gustaría mejorar');

  const intro = h(
    'p',
    { class: 'contact__intro', id: 'support-dialog-intro' },
    '¿Encontraste un problema o tenés una sugerencia? Contanos.',
  );
  const contextHint = h(
    'p',
    { class: 'hint' },
    'El mensaje incluye automáticamente: negocio, tu email, la sección activa, fecha y hora local y navegador.',
  );

  const whatsappLink =
    supportWhatsAppHref('') !== null
      ? h(
          'a',
          {
            class: 'btn btn--primary',
            target: '_blank',
            rel: 'noopener noreferrer',
            'aria-disabled': 'true',
          },
          'Enviar por WhatsApp',
        )
      : null;
  const emailLink =
    supportEmailHref('', '') !== null
      ? h('a', { class: 'btn btn--ghost', 'aria-disabled': 'true' }, 'Enviar por email')
      : null;

  const actions = h('div', { class: 'contact__actions' });
  for (const link of [whatsappLink, emailLink]) {
    if (!link) continue;
    link.addEventListener('click', (event) => {
      if (link.getAttribute('aria-disabled') === 'true') event.preventDefault();
    });
    actions.append(link);
  }

  const form = h(
    'form',
    { class: 'contact', novalidate: true },
    intro,
    kindField,
    messageField,
    contextHint,
    actions,
  );
  form.addEventListener('submit', (event) => event.preventDefault());

  function readKind(): ContactKind | null {
    return select.value === 'problema' || select.value === 'sugerencia' ? select.value : null;
  }

  function currentPayload(): ContactPayload | null {
    const kind = readKind();
    const text = textarea.value.trim();
    if (!kind || text.length < 1 || text.length > CONTACT_MESSAGE_MAX_LENGTH) return null;
    return buildContactPayload(kind, textarea.value, context);
  }

  function setLinkState(link: HTMLAnchorElement | null, href: string | null): void {
    if (!link) return;
    if (href !== null) {
      link.setAttribute('href', href);
      link.removeAttribute('aria-disabled');
    } else {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
    }
  }

  function sync(): void {
    const payload = currentPayload();
    if (payload) {
      setLinkState(whatsappLink, payload.whatsappHref);
      setLinkState(emailLink, payload.emailHref);
    } else {
      setLinkState(whatsappLink, null);
      setLinkState(emailLink, null);
    }
  }

  select.addEventListener('change', sync);
  textarea.addEventListener('input', sync);

  const dialog = showFormDialog('Soporte', form);
  const title = dialog.querySelector<HTMLElement>('.modal__title');
  if (title) title.id = 'support-dialog-title';
  dialog.setAttribute('aria-labelledby', 'support-dialog-title');
  dialog.setAttribute('aria-describedby', 'support-dialog-intro');
  dialog.querySelector('.modal__close')?.classList.add('contact__close');
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    options.trigger.focus();
  });

  sync();
  select.focus();
}
