create extension if not exists citext;

-- ── Tenant y membresías ────────────────────────────────
create table public.businesses (
  id bigint generated always as identity primary key,
  name text not null,
  slug text not null unique,
  whatsapp text,
  instagram text,
  logo_path text,
  panel_access_until date,
  panel_access_enabled boolean not null default true,
  panel_reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint businesses_whatsapp_check
      check (whatsapp is null or whatsapp ~ '^\+[1-9][0-9]{6,14}$'),
    constraint businesses_instagram_check
      check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$')
);

comment on column public.businesses.panel_access_until is
  'Fecha de próximo cobro del acceso al panel (null = sin plazo). La negocia el operador con el negocio (mínimo 6 meses); se fija/actualiza con ops set-panel-access.';
comment on column public.businesses.panel_access_enabled is
  'Habilita la gestión del panel (catálogo/negocio) por RLS. Lo togglea únicamente el operador con ops suspend-panel/resume-panel; nunca el tenant.';
comment on column public.businesses.panel_reminder_sent_at is
  'Marca del último aviso de cobro enviado por el cron semanal. Se resetea al fijar una nueva panel_access_until.';

create table public.business_memberships (
  user_id uuid not null references auth.users(id) on delete cascade,
  business_id bigint not null references public.businesses(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, business_id)
);

-- ── Catálogo ───────────────────────────────────────────
create table public.categories (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete cascade,
  name citext not null,
  description text,
  priority integer not null default 0,
  is_available boolean not null default true,
  is_active boolean not null default true,
  constraint categories_business_name_key unique (business_id, name),
  constraint categories_id_business_key unique (id, business_id),
  constraint categories_state_check check (is_active or not is_available)
);

create table public.products (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete cascade,
  category_id bigint,
  name citext not null,
  description text,
  image_path text,
  dietary_tags text[] not null default '{}',
  allergens text[] not null default '{}',
  is_available boolean not null default true,
  is_active boolean not null default true,
  constraint products_business_name_key unique (business_id, name),
  constraint products_id_business_key unique (id, business_id),
  constraint products_category_business_fk
    foreign key (category_id, business_id)
    references public.categories (id, business_id)
    on delete set null (category_id),
  constraint products_dietary_tags_check
    check (dietary_tags <@ array[
      'vegetariano','vegano','sin_tacc','sin_lactosa','sin_azucar','picante','keto','sin_cerdo'
    ]::text[]),
  constraint products_allergens_check
    check (allergens <@ array[
      'gluten','lacteos','huevo','soja','mani','frutos_secos','pescado','mariscos','mostaza','sesamo','apio','sulfitos'
    ]::text[]),
  constraint products_state_check check (is_active or not is_available)
);

comment on column public.products.dietary_tags is
  'Etiquetas dietarias predefinidas (lista fija validada). Fuente en packages/core/src/tags.ts.';
comment on column public.products.allergens is
  'Alérgenos predefinidos (lista fija validada). Fuente en packages/core/src/tags.ts.';

create table public.variants (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete cascade,
  product_id bigint not null,
  name citext not null,
  size text,
  image_path text,
  unit text not null,
  price numeric(10,2) not null,
  is_available boolean not null default true,
  is_active boolean not null default true,
  constraint variants_business_product_name_key unique (business_id, product_id, name),
  constraint variants_id_business_key unique (id, business_id),
  constraint variants_product_business_fk
    foreign key (product_id, business_id)
    references public.products (id, business_id)
    on delete cascade,
  constraint variants_unit_check check (unit in ('unidad', 'kg', 'lt')),
  constraint variants_price_check check (price >= 0),
  constraint variants_state_check check (is_active or not is_available)
);

create table public.promotions (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete cascade,
  name citext not null,
  description text,
  days integer[] not null default '{}',
  price numeric(10,2) not null,
  is_available boolean not null default true,
  is_active boolean not null default true,
  constraint promotions_business_name_key unique (business_id, name),
  constraint promotions_id_business_key unique (id, business_id),
  constraint promotions_days_check check (days <@ array[0,1,2,3,4,5,6]::int[]),
  constraint promotions_price_check check (price >= 0),
  constraint promotions_state_check check (is_active or not is_available)
);

comment on column public.promotions.days is
  'Días válidos — convención JS Date.getDay(): 0=domingo, 1=lunes, 2=martes, 3=miércoles, 4=jueves, 5=viernes, 6=sábado. Array vacío {} = vale todos los días.';

create table public.promotion_items (
  promotion_id bigint not null,
  variant_id bigint not null,
  quantity integer not null,
  business_id bigint not null,
  constraint promotion_items_pkey primary key (promotion_id, variant_id),
  constraint promotion_items_promotion_fk
    foreign key (promotion_id, business_id)
    references public.promotions (id, business_id)
    on delete cascade,
  constraint promotion_items_variant_fk
    foreign key (variant_id, business_id)
    references public.variants (id, business_id)
    on delete restrict,
  constraint promotion_items_quantity_check check (quantity > 0)
);

-- ── Opciones de producto (personalización de la carta) ─
-- Grupos por plato con reglas min/max; las opciones suman/restan al precio de la
-- variante. Quitar ingredientes = opción con price_delta 0. is_default = "viene con".
create table public.option_groups (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete cascade,
  product_id bigint not null,
  name citext not null,
  min_select integer not null default 0,
  max_select integer,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  constraint option_groups_id_business_key unique (id, business_id),
  constraint option_groups_product_name_key unique (business_id, product_id, name),
  constraint option_groups_product_business_fk
    foreign key (product_id, business_id)
    references public.products (id, business_id)
    on delete cascade,
  constraint option_groups_min_check check (min_select >= 0),
  constraint option_groups_max_check check (max_select is null or max_select >= min_select)
);

comment on column public.option_groups.max_select is
  'Máximo de opciones seleccionables del grupo; null = sin límite. min_select 0 = opcional, >=1 = obligatorio.';

create table public.options (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete cascade,
  group_id bigint not null,
  name citext not null,
  price_delta numeric(10,2) not null default 0,
  is_default boolean not null default false,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  constraint options_id_business_key unique (id, business_id),
  constraint options_group_name_key unique (business_id, group_id, name),
  constraint options_group_business_fk
    foreign key (group_id, business_id)
    references public.option_groups (id, business_id)
    on delete cascade,
  constraint options_price_check check (price_delta >= -9999999.99)
);

-- ── RLS: habilitada en TODAS las tablas ────────────────
alter table public.businesses enable row level security;
alter table public.business_memberships enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.variants enable row level security;
alter table public.promotions enable row level security;
alter table public.promotion_items enable row level security;
alter table public.option_groups enable row level security;
alter table public.options enable row level security;

-- Tenants: lectura pública del negocio + solo miembros
create policy "businesses public read" on public.businesses
  for select to anon using (true);

create policy "members read own business" on public.businesses
  for select to authenticated
  using (id in (select business_id from public.business_memberships where user_id = (select auth.uid())));

create policy "users read own memberships" on public.business_memberships
  for select to authenticated
  using (user_id = (select auth.uid()));

-- El acceso a la gestión requiere panel_access_enabled (lo controla el operador vía ops).
-- panel_access_enabled NO está en el grant de columnas: el tenant no puede auto-habilitarse.
create policy "members update own business" on public.businesses
  for update to authenticated
  using (
    id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and panel_access_enabled
  )
  with check (id in (select business_id from public.business_memberships where user_id = (select auth.uid())));

grant update (name, whatsapp, instagram, logo_path) on public.businesses to authenticated;

-- Catálogo: lectura pública SOLO de lo activo (con cadena de visibilidad completa)
create policy "catalog public read active" on public.categories
  for select to anon using (is_active);
create policy "catalog public read active" on public.products
  for select to anon
  using (
    is_active
    and (category_id is null or exists (
      select 1 from public.categories c where c.id = category_id and c.is_active
    ))
  );
create policy "catalog public read active" on public.variants
  for select to anon
  using (
    is_active
    and exists (
      select 1 from public.products p
      where p.id = product_id and p.is_active
        and (p.category_id is null or exists (
          select 1 from public.categories c where c.id = p.category_id and c.is_active
        ))
    )
  );
create policy "catalog public read active" on public.promotions
  for select to anon using (is_active);
create policy "promotion items public read active promotion" on public.promotion_items
  for select to anon
  using (exists (
    select 1 from public.promotions p
    where p.id = promotion_id and p.is_active
  ));

create policy "catalog public read active" on public.option_groups
  for select to anon
  using (
    is_active
    and exists (
      select 1 from public.products p
      where p.id = product_id and p.is_active
        and (p.category_id is null or exists (
          select 1 from public.categories c where c.id = p.category_id and c.is_active
        ))
    )
  );

create policy "catalog public read active" on public.options
  for select to anon
  using (
    is_active
    and exists (
      select 1 from public.option_groups g
      join public.products p on p.id = g.product_id
      where g.id = group_id and g.is_active and p.is_active
        and (p.category_id is null or exists (
          select 1 from public.categories c where c.id = p.category_id and c.is_active
        ))
    )
  );

-- Catálogo: gestión completa por miembros del negocio (con panel habilitado)
create policy "members manage own categories" on public.categories
  for all to authenticated
  using (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = categories.business_id and b.panel_access_enabled)
  )
  with check (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = categories.business_id and b.panel_access_enabled)
  );

create policy "members manage own products" on public.products
  for all to authenticated
  using (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = products.business_id and b.panel_access_enabled)
  )
  with check (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = products.business_id and b.panel_access_enabled)
  );

create policy "members manage own variants" on public.variants
  for all to authenticated
  using (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = variants.business_id and b.panel_access_enabled)
  )
  with check (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = variants.business_id and b.panel_access_enabled)
  );

create policy "members manage own promotions" on public.promotions
  for all to authenticated
  using (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = promotions.business_id and b.panel_access_enabled)
  )
  with check (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = promotions.business_id and b.panel_access_enabled)
  );

create policy "members manage own promotion items" on public.promotion_items
  for all to authenticated
  using (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = promotion_items.business_id and b.panel_access_enabled)
  )
  with check (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = promotion_items.business_id and b.panel_access_enabled)
  );

create policy "members manage own option groups" on public.option_groups
  for all to authenticated
  using (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = option_groups.business_id and b.panel_access_enabled)
  )
  with check (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = option_groups.business_id and b.panel_access_enabled)
  );

create policy "members manage own options" on public.options
  for all to authenticated
  using (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = options.business_id and b.panel_access_enabled)
  )
  with check (
    business_id in (select business_id from public.business_memberships where user_id = (select auth.uid()))
    and exists (select 1 from public.businesses b where b.id = options.business_id and b.panel_access_enabled)
  );

-- ── Índices ────────────────────────────────────────────
create index business_memberships_business_id_idx on public.business_memberships (business_id);
create index categories_business_priority_idx on public.categories (business_id, priority);
create index products_category_id_idx on public.products (category_id);
create index variants_product_id_idx on public.variants (product_id);
create index promotion_items_business_id_idx on public.promotion_items (business_id);
create index promotion_items_variant_id_idx on public.promotion_items (variant_id);
create index option_groups_product_id_idx on public.option_groups (product_id);
create index options_group_id_idx on public.options (group_id);
create index products_dietary_tags_idx on public.products using gin (dietary_tags);
create index products_allergens_idx on public.products using gin (allergens);

-- ── Trigger: mantener updated_at en businesses ────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

create trigger businesses_set_updated_at
  before update on public.businesses
  for each row
  execute function public.set_updated_at();

-- ── Borrado ordenado de un negocio (uso interno vía ops) ──

create or replace function public.delete_business(p_business_id bigint)
returns void
language sql
set search_path = ''
as $$
  delete from public.business_memberships where business_id = p_business_id;
  delete from public.promotion_items where business_id = p_business_id;
  delete from public.promotions where business_id = p_business_id;
  delete from public.options where business_id = p_business_id;
  delete from public.option_groups where business_id = p_business_id;
  delete from public.variants where business_id = p_business_id;
  delete from public.products where business_id = p_business_id;
  delete from public.categories where business_id = p_business_id;
  delete from public.businesses where id = p_business_id;
$$;

revoke all on function public.delete_business(bigint) from public, anon, authenticated;
grant execute on function public.delete_business(bigint) to service_role;

-- ── Alta/edición transaccional de promociones (admin) ──
create or replace function public.save_promotion(
  p_promotion_id bigint,
  p_business_id bigint,
  p_name text,
  p_description text,
  p_days integer[],
  p_price numeric,
  p_is_active boolean,
  p_is_available boolean,
  p_items jsonb
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if p_promotion_id is null then
    insert into public.promotions (business_id, name, description, days, price, is_active, is_available)
    values (p_business_id, p_name, p_description, p_days, p_price, p_is_active, p_is_available)
    returning id into v_id;
  else
    update public.promotions
    set name = p_name,
        description = p_description,
        days = p_days,
        price = p_price,
        is_active = p_is_active,
        is_available = p_is_available
    where id = p_promotion_id and business_id = p_business_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Promoción inexistente o sin permiso';
    end if;
  end if;

  delete from public.promotion_items
  where promotion_id = v_id and business_id = p_business_id;

  insert into public.promotion_items (promotion_id, variant_id, quantity, business_id)
  select v_id, (item->>'variant_id')::bigint, (item->>'quantity')::int, p_business_id
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as item;

  return v_id;
end;
$$;

revoke all on function public.save_promotion(bigint, bigint, text, text, integer[], numeric, boolean, boolean, jsonb) from public, anon;
grant execute on function public.save_promotion(bigint, bigint, text, text, integer[], numeric, boolean, boolean, jsonb) to authenticated;

-- ── Imágenes (Storage) ─────────────────────────────
-- Bucket público. Límites del bucket = frontera real
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 2097152,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- RLS Storage: solo miembros del negocio escriben/borran en SU carpeta.
-- Sin policy UPDATE a propósito: los uploads van siempre a un UUID nuevo
-- (reemplazo = borrar el viejo + insertar el nuevo) → evita el gotcha del upsert.
create policy "product images insert own business"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and array_length(storage.foldername(name), 1) >= 2
    and (storage.foldername(name))[1] in (
      select business_id::text from public.business_memberships
      where user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.businesses b
      where b.id = (storage.foldername(name))[1]::bigint and b.panel_access_enabled
    )
  );

create policy "product images delete own business"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] in (
      select business_id::text from public.business_memberships
      where user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.businesses b
      where b.id = (storage.foldername(name))[1]::bigint and b.panel_access_enabled
    )
  );

-- GC de huérfanos: security definer (solo pg_cron/service_role; ver §21).
-- Supabase bloquea el DELETE directo sobre storage.objects (protect_delete):
-- el borrado va por la Storage API vía pg_net. Las credenciales (URL base del
-- storage + service key) viven en Supabase Vault, creadas por el desarrollador
-- (nunca en el repositorio): vault.create_secret('<url>/storage/v1', 'storage_service_url')
-- y vault.create_secret('<service_key>', 'storage_service_key').
-- Cubre los 3 tipos de referencia: productos, variantes y logos de negocio.
create or replace function public.delete_orphan_images(p_bucket text, p_min_age interval)
returns int
language plpgsql
set search_path = ''
security definer
as $$
declare
  v_base text;
  v_key  text;
  v_queued int := 0;
  v_row record;
begin
  select decrypted_secret into v_base from vault.decrypted_secrets where name = 'storage_service_url';
  select decrypted_secret into v_key  from vault.decrypted_secrets where name = 'storage_service_key';
  if v_base is null or v_key is null then
    raise exception 'Faltan secretos de Storage en vault: storage_service_url / storage_service_key';
  end if;
  for v_row in
    select o.name
    from storage.objects o
    where o.bucket_id = p_bucket
      and o.created_at < now() - p_min_age
      and array_length(storage.foldername(o.name), 1) >= 2
      and (storage.foldername(o.name))[1] ~ '^[0-9]+$'
      and not exists (
        select 1 from public.products p
        where p.business_id = (storage.foldername(o.name))[1]::bigint
          and p.image_path = o.name
      )
      and not exists (
        select 1 from public.variants v
        where v.business_id = (storage.foldername(o.name))[1]::bigint
          and v.image_path = o.name
      )
      and not exists (
        select 1 from public.businesses b
        where b.id = (storage.foldername(o.name))[1]::bigint
          and b.logo_path = o.name
      )
  loop
    perform net.http_delete(
      url := v_base || '/object/' || p_bucket || '/' || v_row.name,
      headers := jsonb_build_object(
        'apikey', v_key,
        'Authorization', 'Bearer ' || v_key
      )
    );
    v_queued := v_queued + 1;
  end loop;
  return v_queued;
end;
$$;

revoke all on function public.delete_orphan_images(text, interval) from public, anon, authenticated;

create extension if not exists pg_net;
create extension if not exists supabase_vault with schema vault;

-- Job diario (03:00 UTC), antigüedad mínima 48 h.
-- pg_cron ya viene instalado por la plataforma (event trigger issue_pg_cron_access
-- gestiona los permisos del schema cron): NO crear la extensión ni conceder permisos aquí.
-- Se opera como postgres porque cron.job tiene RLS por username (cron_job_policy)
-- y el rol de la migración (cli_login_postgres) no vería un job ajeno.
set role postgres;
select cron.unschedule(jobid) from cron.job where jobname = 'product-images-gc';
select cron.schedule('product-images-gc', '0 3 * * *',
  $$ select public.delete_orphan_images('product-images', interval '2 days') $$);
reset role;

-- RPC genérica para que ops cree/actualice secrets de Vault (setup-vault / setup-notify).
-- Solo service_role puede ejecutarlo; security definer (owner postgres) accede a vault.
-- El valor del secreto llega por parámetro RPC desde ops; nunca en la migración.
create or replace function public.set_app_secret(p_name text, p_value text)
returns void
language plpgsql
set search_path = ''
security definer
as $$
begin
  if not exists (select 1 from vault.secrets where name = p_name) then
    perform vault.create_secret(p_value, p_name);
  else
    perform vault.update_secret(
      (select id from vault.secrets where name = p_name),
      p_value
    );
  end if;
end;
$$;

revoke all on function public.set_app_secret(text, text) from public, anon, authenticated;
grant execute on function public.set_app_secret(text, text) to service_role;

-- ── Aviso de cobro del acceso al panel ────────────────
-- Cron semanal: busca negocios con panel_access_until vencido y sin aviso enviado,
-- manda un email al operador vía Maileroo (pg_net) y marca panel_reminder_sent_at.
-- El acceso NO se corta solo: lo suspende el operador con ops (suspend-panel).
-- Secrets en Vault (los setea ops setup-notify): maileroo_api_key,
-- panel_notify_email y panel_notify_from.
create or replace function public.notify_panel_due()
returns int
language plpgsql
set search_path = ''
security definer
as $$
declare
  v_key   text;
  v_to    text;
  v_from  text;
  v_count int;
  v_body  text;
begin
  select decrypted_secret into v_key  from vault.decrypted_secrets where name = 'maileroo_api_key';
  select decrypted_secret into v_to   from vault.decrypted_secrets where name = 'panel_notify_email';
  select decrypted_secret into v_from from vault.decrypted_secrets where name = 'panel_notify_from';
  if v_key is null or v_to is null or v_from is null then
    raise exception 'Faltan secretos en vault: maileroo_api_key / panel_notify_email / panel_notify_from';
  end if;

  select count(*),
         coalesce(string_agg(slug || ' (vence ' || panel_access_until || ')', E'\n'), '')
    into v_count, v_body
  from public.businesses
  where panel_access_until is not null
    and panel_access_until <= (now() at time zone 'America/Argentina/Buenos_Aires')::date
    and panel_reminder_sent_at is null;

  if v_count = 0 then
    return 0;
  end if;

  update public.businesses set panel_reminder_sent_at = now()
  where panel_access_until is not null
    and panel_access_until <= (now() at time zone 'America/Argentina/Buenos_Aires')::date
    and panel_reminder_sent_at is null;

  perform net.http_post(
    url := 'https://smtp.maileroo.com/api/v2/emails',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Api-Key', v_key
    ),
    body := jsonb_build_object(
      'from', jsonb_build_object('address', v_from),
      'to', jsonb_build_array(jsonb_build_object('address', v_to)),
      'subject', 'Paneles con cobro vencido (' || v_count || ')',
      'plain', 'Negocios con fecha de cobro pasada:' || E'\n\n' || v_body
    )
  );

  return v_count;
end;
$$;

revoke all on function public.notify_panel_due() from public, anon, authenticated;

-- Job semanal (lunes 12:00 UTC ≈ 09:00 ARG). Idempotente (unschedule por jobname).
-- pg_cron ya viene instalado por la plataforma (ver bloque del GC más arriba).
set role postgres;
select cron.unschedule(jobid) from cron.job where jobname = 'panel-access-reminder';
select cron.schedule('panel-access-reminder', '0 12 * * 1',
  $$ select public.notify_panel_due() $$);
reset role;
