import { randomBytes } from 'node:crypto';

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const WHATSAPP_RE = /^\+[1-9][0-9]{6,14}$/;
export const INSTAGRAM_RE = /^[A-Za-z0-9._]{1,30}$/;

export function isValidSlug(value: string): boolean {
  return SLUG_RE.test(value);
}

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value);
}

export function isValidWhatsapp(value: string): boolean {
  return WHATSAPP_RE.test(value);
}

export function isValidInstagram(value: string): boolean {
  return INSTAGRAM_RE.test(value);
}

export function generatePassword(length = 16): string {
  return randomBytes(length).toString('base64url');
}