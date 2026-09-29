import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

export function createAdminClient(url: string, secretKey: string): SupabaseClient {
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function getUserByEmail(admin: SupabaseClient, email: string): Promise<User | null> {
  const { data, error } = await admin.auth.admin.listUsers();
  if (error) throw new Error(`Error consultando usuarios: ${error.message}`);
  return data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase()) ?? null;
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

export async function inviteUser(admin: SupabaseClient, email: string): Promise<User> {
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email);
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
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw new Error(`Error consultando usuarios: ${error.message}`);
  return data.users;
}