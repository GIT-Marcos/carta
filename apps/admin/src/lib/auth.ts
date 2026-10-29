import { supabase } from './supabase';
import { isAuthApiError } from '@supabase/supabase-js';
import type { User } from '@supabase/supabase-js';
import { formatError } from './errors';

// Política de contraseñas: la fuente de verdad es el dashboard de Supabase
// (Authentication → Policies, "Minimum password length"). Mantener este valor
// alineado manualmente; el servidor siempre aplica la validación real.
export const PASSWORD_MIN_LENGTH = 8;

let guardRegistered = false;

function registerSignOutGuard(): void {
  if (guardRegistered) return;
  guardRegistered = true;
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' && !session) {
      window.location.assign('/login');
    }
  });
}

export async function requireSession(): Promise<User | null> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    window.location.assign('/login');
    return null;
  }
  registerSignOutGuard();
  return data.session.user;
}

export async function redirectIfAuthenticated(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    window.location.assign('/');
  }
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error('[admin:auth:sign-in]', error);
    throw error;
  }
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error('[admin:auth:sign-out]', error);
    throw error;
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) {
    console.error('[admin:auth:reset-request]', error);
    throw error;
  }
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error('[admin:auth:update-password]', error);
    throw error;
  }
}

// Requiere la contraseña actual: el servidor la valida cuando
// "Require current password when updating" está activo en el dashboard
// (los flujos de recuperación quedan exentos a nivel servidor).
// El nombre snake_case corresponde a supabase-js 2.117.1
// (UserAttributes.current_password); verificar el tipo si se actualiza el paquete.
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
    current_password: currentPassword,
  });
  if (error) {
    console.error('[admin:auth:change-password]', error);
    throw error;
  }
}

const KNOWN_AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Email o contraseña incorrectos.',
  over_email_send_rate_limit: 'Demasiados intentos. Esperá un momento y volvé a intentar.',
  weak_password: 'La contraseña es demasiado débil.',
  same_password: 'La nueva contraseña no puede ser igual a la anterior.',
  email_not_confirmed: 'El email aún no fue confirmado.',
  current_password_invalid: 'La contraseña actual es incorrecta.',
  current_password_required: 'Ingresá tu contraseña actual para cambiarla.',
};

export function authErrorMessage(error: unknown): string {
  if (
    isAuthApiError(error) &&
    typeof error.code === 'string' &&
    Object.hasOwn(KNOWN_AUTH_MESSAGES, error.code)
  ) {
    return KNOWN_AUTH_MESSAGES[error.code];
  }
  return formatError(error);
}