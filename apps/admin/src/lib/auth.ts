import { supabase } from './supabase';
import { PENDING_AUTH_STORAGE_KEY, clearPendingAuth, pendingAuthPath } from './pending-auth';
import {
  isAuthApiError,
  isAuthRetryableFetchError,
  isAuthWeakPasswordError,
} from '@supabase/supabase-js';
import type { User } from '@supabase/supabase-js';

// Política de contraseñas: la fuente de verdad es el dashboard de Supabase
// (Authentication → Policies, "Minimum password length"). Mantener este valor
// alineado manualmente; el servidor siempre aplica la validación real.
export const PASSWORD_MIN_LENGTH = 8;
// Límite de bcrypt que aplica GoTrue (72 bytes). El maxlength HTML cuenta
// caracteres UTF-16, así que acentos/emoji pueden superar esos bytes: el
// servidor sigue siendo la fuente de verdad.
export const PASSWORD_MAX_LENGTH = 72;

let guardRegistered = false;

function registerSignOutGuard(): void {
  if (guardRegistered) return;
  guardRegistered = true;
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' && !session) {
      window.location.assign('/login');
    }
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== PENDING_AUTH_STORAGE_KEY) return;
    const path = pendingAuthPath();
    if (path) window.location.assign(path);
  });
}

export async function requireSession(): Promise<User | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) console.error('[admin:auth:get-session]', error);
  const pendingPath = pendingAuthPath();
  if (pendingPath) {
    window.location.assign(pendingPath);
    return null;
  }
  if (!data.session) {
    window.location.assign('/login');
    return null;
  }
  registerSignOutGuard();
  return data.session.user;
}

export async function redirectIfAuthenticated(): Promise<void> {
  const { data, error } = await supabase.auth.getSession();
  if (error) console.error('[admin:auth:get-session]', error);
  if (data.session) {
    window.location.assign(pendingAuthPath() ?? '/');
  }
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error('[admin:auth:sign-in]', error);
    throw error;
  }
  clearPendingAuth();
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error('[admin:auth:sign-out]', error);
    throw error;
  }
  clearPendingAuth();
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

// Requiere la contraseña actual: el dashboard tiene activo "Require current
// password when updating" (espejo local: [auth.email] require_current_password
// en supabase/config.toml). Las sesiones OTP, recovery e invitación quedan
// exentas a nivel servidor.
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

const NETWORK_AUTH_MESSAGE = 'No pudimos conectarnos. Revisá tu conexión y reintentá.';
const SERVICE_AUTH_MESSAGE =
  'El servicio de autenticación no está disponible. Esperá unos minutos y reintentá.';
const GENERIC_AUTH_MESSAGE = 'No pudimos completar la operación. Reintentá.';
const SESSION_AUTH_MESSAGE = 'Tu sesión venció. Volvé a iniciar sesión.';

const KNOWN_AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Email o contraseña incorrectos.',
  over_email_send_rate_limit: 'Demasiados intentos. Esperá un momento y volvé a intentar.',
  over_request_rate_limit: 'Demasiados intentos. Esperá unos minutos y volvé a intentar.',
  weak_password: 'La contraseña es demasiado débil.',
  same_password: 'La nueva contraseña no puede ser igual a la anterior.',
  email_not_confirmed: 'El email aún no fue confirmado.',
  email_address_invalid: 'El email no es válido.',
  current_password_invalid: 'La contraseña actual es incorrecta.',
  current_password_required: 'Ingresá tu contraseña actual para cambiarla.',
  session_expired: SESSION_AUTH_MESSAGE,
  session_not_found: SESSION_AUTH_MESSAGE,
  refresh_token_not_found: SESSION_AUTH_MESSAGE,
  reauthentication_needed: 'Volvé a iniciar sesión para continuar.',
  validation_failed: 'Revisá los datos ingresados.',
  request_timeout: NETWORK_AUTH_MESSAGE,
};

export function authErrorMessage(error: unknown): string {
  if (isAuthWeakPasswordError(error)) {
    return KNOWN_AUTH_MESSAGES.weak_password;
  }
  if (
    isAuthApiError(error) &&
    typeof error.code === 'string' &&
    Object.hasOwn(KNOWN_AUTH_MESSAGES, error.code)
  ) {
    return KNOWN_AUTH_MESSAGES[error.code];
  }
  if (error instanceof Error && error.name === 'AuthSessionMissingError') {
    return SESSION_AUTH_MESSAGE;
  }
  if (isAuthRetryableFetchError(error)) {
    return error.status >= 500 ? SERVICE_AUTH_MESSAGE : NETWORK_AUTH_MESSAGE;
  }
  if (error instanceof TypeError) {
    return NETWORK_AUTH_MESSAGE;
  }
  return GENERIC_AUTH_MESSAGE;
}