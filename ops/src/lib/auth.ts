import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

export function createAdminClient(url: string, secretKey: string): SupabaseClient {
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

// No usar data.nextPage/lastPage del SDK para paginar: en la versión instalada la
// página se parsea del header Link con substring(0,1) y se rompe en páginas >= 10.
// Se pagina con contador propio y corte por tamaño de página.
const USERS_PER_PAGE = 1000;
const MAX_PAGES = 1000;

async function fetchUsersPage(admin: SupabaseClient, page: number): Promise<User[]> {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: USERS_PER_PAGE });
  if (error) throw new Error(`Error consultando usuarios: ${error.message}`);
  return data.users;
}

export async function getUserByEmail(admin: SupabaseClient, email: string): Promise<User | null> {
  const target = email.toLowerCase();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const users = await fetchUsersPage(admin, page);
    const hit = users.find((u) => u.email?.toLowerCase() === target);
    if (hit) return hit;
    if (users.length < USERS_PER_PAGE) return null;
  }
  throw new Error('getUserByEmail: se superó el máximo de páginas buscando usuarios');
}

export async function createUser(
  admin: SupabaseClient,
  email: string,
  password: string,
): Promise<User> {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw new Error(`Error creando usuario: ${error.message}`);
  if (!data.user) throw new Error('No se obtuvo el usuario creado');
  return data.user;
}

export async function inviteUser(
  admin: SupabaseClient,
  email: string,
  redirectTo: string,
): Promise<User> {
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
  if (error) throw new Error(`Error enviando invitación: ${error.message}`);
  if (!data.user) throw new Error('No se obtuvo el usuario invitado');
  return data.user;
}

export async function deleteUser(admin: SupabaseClient, userId: string): Promise<void> {
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw new Error(`Error borrando usuario: ${error.message}`);
}

export async function updateUserPassword(
  admin: SupabaseClient,
  userId: string,
  password: string,
): Promise<void> {
  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) throw new Error(`Error actualizando password: ${error.message}`);
}

export async function listAllUsers(admin: SupabaseClient): Promise<User[]> {
  const all: User[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const users = await fetchUsersPage(admin, page);
    all.push(...users);
    if (users.length < USERS_PER_PAGE) return all;
  }
  throw new Error('listAllUsers: se superó el máximo de páginas listando usuarios');
}