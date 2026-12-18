import { whatsappUrl } from '@carta/core';

export const SUPPORT_WHATSAPP = '+5493512477639';
export const SUPPORT_EMAIL = 'm.pardo.agustin@gmail.com';

export const RENEWAL_MESSAGE = 'Hola, necesito renovar el acceso al panel.';
export const RENEWAL_EMAIL_SUBJECT = 'Renovación del acceso al panel';

export const HELP_MESSAGE = 'Hola, necesito ayuda con el panel.';
export const HELP_EMAIL_SUBJECT = 'Ayuda con el panel';

export function supportWhatsAppHref(message: string = RENEWAL_MESSAGE): string | null {
  const digits = SUPPORT_WHATSAPP.replace(/\D/g, '');
  return digits ? whatsappUrl(SUPPORT_WHATSAPP, message) : null;
}

export function supportEmailHref(
  subject: string = RENEWAL_EMAIL_SUBJECT,
  body: string = RENEWAL_MESSAGE,
): string | null {
  const email = SUPPORT_EMAIL.trim();
  if (!email.includes('@')) return null;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
