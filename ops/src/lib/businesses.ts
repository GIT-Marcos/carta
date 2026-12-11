import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface BusinessRow {
  id: number;
  slug: string;
  name: string;
  whatsapp: string | null;
  instagram: string | null;
  panel_access_until: string | null;
  panel_access_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface MembershipRow {
  user_id: string;
  business_id: number;
}

export interface MembershipWithBusiness extends MembershipRow {
  slug: string;
}

export interface BusinessUpdate {
  name?: string;
  whatsapp?: string | null;
  instagram?: string | null;
  site_url?: string | null;
}

export function createDataClient(url: string, secretKey: string): SupabaseClient {
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getBusinessBySlug(
  db: SupabaseClient,
  slug: string,
): Promise<BusinessRow | null> {
  const { data, error } = await db
    .from('businesses')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw new Error(`Error consultando negocio: ${error.message}`);
  return data;
}

export async function upsertBusiness(
  db: SupabaseClient,
  slug: string,
  update: BusinessUpdate,
): Promise<number> {
  const existing = await getBusinessBySlug(db, slug);
  if (existing) {
    const patch: Record<string, unknown> = {};
    if (update.name !== undefined) patch.name = update.name;
    if (update.whatsapp !== undefined) patch.whatsapp = update.whatsapp;
    if (update.instagram !== undefined) patch.instagram = update.instagram;
    if (Object.keys(patch).length > 0) {
      const { error } = await db.from('businesses').update(patch).eq('id', existing.id);
      if (error) throw new Error(`Error actualizando negocio: ${error.message}`);
    }
    return existing.id;
  }
  if (!update.name) throw new Error(`El negocio "${slug}" no existe y falta --name para crearlo`);
  const { data, error } = await db
    .from('businesses')
    .insert({
      slug,
      name: update.name,
      whatsapp: update.whatsapp ?? null,
      instagram: update.instagram ?? null,
    })
    .select('id')
    .single();
  if (error) throw new Error(`Error creando negocio: ${error.message}`);
  return data.id as number;
}

export async function listMembershipsWithBusinessByUser(
  db: SupabaseClient,
  userId: string,
): Promise<MembershipWithBusiness[]> {
  const { data, error } = await db
    .from('business_memberships')
    .select('user_id, business_id, businesses(slug)')
    .eq('user_id', userId);
  if (error) throw new Error(`Error consultando membresías: ${error.message}`);
  return (data ?? []).map((row: {
    user_id: string;
    business_id: number;
    businesses: { slug: string } | { slug: string }[] | null;
  }) => ({
    user_id: row.user_id,
    business_id: row.business_id,
    slug: Array.isArray(row.businesses)
      ? row.businesses[0]?.slug ?? ''
      : row.businesses?.slug ?? '',
  }));
}

export function membershipConflictError(currentSlug: string): Error {
  return new Error(
    `El usuario ya pertenece a "${currentSlug}"; quitá esa membresía con remove-member o usá otra cuenta`,
  );
}

export async function addMembership(
  db: SupabaseClient,
  userId: string,
  businessId: number,
): Promise<void> {
  const memberships = await listMembershipsWithBusinessByUser(db, userId);
  const conflict = memberships.find((m) => m.business_id !== businessId);
  if (conflict) throw membershipConflictError(conflict.slug);
  const { error } = await db
    .from('business_memberships')
    .upsert({ user_id: userId, business_id: businessId }, { onConflict: 'user_id,business_id' });
  if (error) throw new Error(`Error agregando membresía: ${error.message}`);
}

export async function getMembership(
  db: SupabaseClient,
  userId: string,
  businessId: number,
): Promise<MembershipRow | null> {
  const { data, error } = await db
    .from('business_memberships')
    .select('user_id, business_id')
    .eq('user_id', userId)
    .eq('business_id', businessId)
    .maybeSingle();
  if (error) throw new Error(`Error consultando membresía: ${error.message}`);
  return data;
}

export async function removeMembership(
  db: SupabaseClient,
  userId: string,
  businessId: number,
): Promise<void> {
  const { error } = await db
    .from('business_memberships')
    .delete()
    .eq('user_id', userId)
    .eq('business_id', businessId);
  if (error) throw new Error(`Error removiendo membresía: ${error.message}`);
}

export async function updateBusiness(
  db: SupabaseClient,
  businessId: number,
  update: BusinessUpdate,
): Promise<void> {
  const patch: Record<string, unknown> = {};
  if (update.name !== undefined) patch.name = update.name;
  if (update.whatsapp !== undefined) patch.whatsapp = update.whatsapp;
  if (update.instagram !== undefined) patch.instagram = update.instagram;
  if (update.site_url !== undefined) patch.site_url = update.site_url;
  if (Object.keys(patch).length === 0) throw new Error('No se indicaron campos para actualizar');
  const { error } = await db.from('businesses').update(patch).eq('id', businessId);
  if (error) throw new Error(`Error actualizando negocio: ${error.message}`);
}

export async function setPanelAccess(
  db: SupabaseClient,
  businessId: number,
  until: string,
): Promise<void> {
  const { error } = await db
    .from('businesses')
    .update({
      panel_access_until: until,
      panel_access_enabled: true,
    })
    .eq('id', businessId);
  if (error) throw new Error(`Error actualizando el acceso al panel: ${error.message}`);
}

export async function setPanelEnabled(
  db: SupabaseClient,
  businessId: number,
  enabled: boolean,
): Promise<void> {
  const { error } = await db
    .from('businesses')
    .update({ panel_access_enabled: enabled })
    .eq('id', businessId);
  if (error) {
    throw new Error(`Error ${enabled ? 'habilitando' : 'suspendiendo'} el panel: ${error.message}`);
  }
}

export async function listBusinesses(db: SupabaseClient): Promise<BusinessRow[]> {
  const { data, error } = await db.from('businesses').select('*').order('slug');
  if (error) throw new Error(`Error listando negocios: ${error.message}`);
  return data ?? [];
}

export async function listMembershipsByBusiness(
  db: SupabaseClient,
  businessId: number,
): Promise<MembershipRow[]> {
  const { data, error } = await db
    .from('business_memberships')
    .select('user_id, business_id')
    .eq('business_id', businessId);
  if (error) throw new Error(`Error consultando miembros: ${error.message}`);
  return data ?? [];
}

export async function listAllMemberships(db: SupabaseClient): Promise<MembershipRow[]> {
  const { data, error } = await db
    .from('business_memberships')
    .select('user_id, business_id');
  if (error) throw new Error(`Error consultando membresías: ${error.message}`);
  return data ?? [];
}

export async function listMembershipsByUser(
  db: SupabaseClient,
  userId: string,
): Promise<MembershipRow[]> {
  const { data, error } = await db
    .from('business_memberships')
    .select('user_id, business_id')
    .eq('user_id', userId);
  if (error) throw new Error(`Error consultando membresías: ${error.message}`);
  return data ?? [];
}

export async function deleteBusinessData(db: SupabaseClient, businessId: number): Promise<void> {
  const { error } = await db.rpc('delete_business', { p_business_id: businessId });
  if (error) throw new Error(`Error borrando negocio: ${error.message}`);
}