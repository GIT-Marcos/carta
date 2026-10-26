import { whatsappUrl } from '@pedidos/core';

export const SUPPORT_WHATSAPP = '+5493512477639';
export const SUPPORT_EMAIL = 'm.pardo.agustin@gmail.com';
export const SUPPORT_MESSAGE = 'Hola, necesito renovar el acceso al panel.';
export const SUPPORT_EMAIL_SUBJECT = 'Renovación del acceso al panel';
export const SUPPORT_EMAIL_BODY = 'Hola, necesito renovar el acceso al panel.';

export function supportWhatsAppHref(): string | null {
  const digits = SUPPORT_WHATSAPP.replace(/\D/g, '');
  return digits ? whatsappUrl(SUPPORT_WHATSAPP, SUPPORT_MESSAGE) : null;
}

export function supportEmailHref(): string | null {
  const email = SUPPORT_EMAIL.trim();
  if (!email.includes('@')) return null;
  const subject = encodeURIComponent(SUPPORT_EMAIL_SUBJECT);
  const body = encodeURIComponent(SUPPORT_EMAIL_BODY);
  return `mailto:${email}?subject=${subject}&body=${body}`;
}
