create schema if not exists extensions;
create extension if not exists citext with schema extensions;

-- ── Tenant y membresías ────────────────────────────────
create table public.businesses (
  id bigint generated always as identity primary key,
  name text not null,
  slug text not null unique,
  whatsapp text,
  instagram text,
  logo_path text,
  site_url text,
  panel_access_until date,
  panel_access_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint businesses_whatsapp_check
      check (whatsapp is null or whatsapp ~ '^\+[1-9][0-9]{6,14}$'),
    constraint businesses_instagram_check
      check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$'),
    constraint businesses_site_url_check
      check (site_url is null or site_url ~ '^https://[^[:space:]]+$'),
    constraint businesses_slug_check
      check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 63),
    constraint businesses_name_length_check
      check (char_length(name) <= 200)
);

comment on column public.businesses.panel_access_until is
  'Fecha de próximo cobro del acceso al panel (null = sin plazo). La negocia el operador con el negocio (mínimo 6 meses); se fija/actualiza con ops set-panel-access.';
comment on column public.businesses.panel_access_enabled is
  'Habilita la gestión del panel (catálogo/negocio) por RLS. Lo togglea únicamente el operador con ops suspend-panel/resume-panel; nunca el tenant.';
comment on column public.businesses.site_url is
  'URL pública del sitio del negocio (solo https). La fija únicamente el operador con ops update-business --site-url; alimenta el QR del catálogo del panel. null = QR sin habilitar.';

alter table public.businesses
  add column address text constraint businesses_address_check check (char_length(address) <= 300),
  add column locality text constraint businesses_locality_check check (char_length(locality) <= 140),
  add column delivery_fee numeric(10,2)
    constraint businesses_delivery_fee_check check (delivery_fee is null or delivery_fee >= 0),
  add column delivery_fee_enabled boolean not null default false
    constraint businesses_delivery_fee_required_check check (not delivery_fee_enabled or delivery_fee is not null);

comment on column public.businesses.address is
  'Dirección del local (calle y número). Pública del negocio; la edita el tenant desde el panel; texto libre.';
comment on column public.businesses.locality is
  'Localidad del local. Pública del negocio; la edita el tenant desde el panel; texto libre.';
comment on column public.businesses.delivery_fee is
  'Recargo de envío fijo por orden (null = sin fee cargado). Lo edita el tenant desde el panel (sección Negocio); se suma al encargo solo para entrega a domicilio.';
comment on column public.businesses.delivery_fee_enabled is
  'Muestra el recargo de envío en el sitio (selector entrega/retiro en el carrito). Default false: no cambia el comportamiento de los negocios existentes.';

create table public.business_memberships (
  user_id uuid not null references auth.users(id) on delete cascade,
  business_id bigint not null references public.businesses(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint business_memberships_user_id_key unique (user_id),
  primary key (user_id, business_id)
);

-- ── Catálogo ───────────────────────────────────────────
create table public.categories (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete cascade,
  name extensions.citext not null,
  description text,
  sort_order integer not null default 0,
  is_available boolean not null default true,
  is_active boolean not null default true,
  constraint categories_business_name_key unique (business_id, name),
  constraint categories_id_business_key unique (id, business_id),
  constraint categories_sort_order_check check (sort_order >= 0),
  constraint categories_state_check check (is_active or not is_available),
  constraint categories_name_length_check check (char_length(name) <= 200),
  constraint categories_description_length_check check (char_length(description) <= 2000)
);

create table public.products (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete cascade,
  category_id bigint,
  name extensions.citext not null,
  description text,
  image_path text,
  dietary_tags text[] not null default '{}',
  allergens text[] not null default '{}',
  sort_order integer not null default 0,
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
  constraint products_sort_order_check check (sort_order >= 0),
  constraint products_state_check check (is_active or not is_available),
  constraint products_name_length_check check (char_length(name) <= 200),
  constraint products_description_length_check check (char_length(description) <= 2000)
);

comment on column public.products.dietary_tags is
  'Etiquetas dietarias predefinidas (lista fija validada). Fuente en packages/core/src/tags.ts.';
comment on column public.products.allergens is
  'Alérgenos predefinidos (lista fija validada). Fuente en packages/core/src/tags.ts.';
comment on column public.categories.sort_order is
  'Orden de presentación por negocio (ascendente, denso 0..N-1). Lo mantiene el panel vía reorder_category; los ítems nuevos van al final.';
comment on column public.products.sort_order is
  'Orden dentro de la categoría (category_id nulo = "Sin categoría"). Ascendente, denso. Lo mantiene el panel vía reorder_product.';

create table public.presentations (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete cascade,
  product_id bigint not null,
  name extensions.citext not null,
  price numeric(10,2) not null,
  is_available boolean not null default true,
  is_active boolean not null default true,
  constraint presentations_business_product_name_key unique (business_id, product_id, name),
  constraint presentations_id_business_key unique (id, business_id),
  constraint presentations_product_business_fk
    foreign key (product_id, business_id)
    references public.products (id, business_id)
    on delete cascade,
  constraint presentations_price_check check (price >= 0),
  constraint presentations_state_check check (is_active or not is_available),
  constraint presentations_name_length_check check (char_length(name) <= 200)
);

create table public.promotions (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete cascade,
  name extensions.citext not null,
  description text,
  days integer[] not null default '{}',
  price numeric(10,2) not null,
  is_available boolean not null default true,
  is_active boolean not null default true,
  constraint promotions_business_name_key unique (business_id, name),
  constraint promotions_id_business_key unique (id, business_id),
  constraint promotions_days_check check (days <@ array[0,1,2,3,4,5,6]::int[]),
  constraint promotions_price_check check (price >= 0),
  constraint promotions_state_check check (is_active or not is_available),
  constraint promotions_name_length_check check (char_length(name) <= 200),
  constraint promotions_description_length_check check (char_length(description) <= 2000)
);

comment on column public.promotions.days is
  'Días válidos — convención JS Date.getDay(): 0=domingo, 1=lunes, 2=martes, 3=miércoles, 4=jueves, 5=viernes, 6=sábado. Array vacío {} = vale todos los días.';

create table public.promotion_items (
  promotion_id bigint not null,
  presentation_id bigint not null,
  quantity integer not null,
  business_id bigint not null,
  constraint promotion_items_pkey primary key (promotion_id, presentation_id),
  constraint promotion_items_promotion_fk
    foreign key (promotion_id, business_id)
    references public.promotions (id, business_id)
    on delete cascade,
  constraint promotion_items_presentation_fk
    foreign key (presentation_id, business_id)
    references public.presentations (id, business_id)
    on delete restrict,
  constraint promotion_items_quantity_check check (quantity > 0)
);

-- ── Opciones de producto (personalización de la carta) ─
-- Grupos por producto con reglas min/max; las opciones suman/restan al precio de la
-- presentación. Quitar ingredientes = opción con price_delta 0. is_default = "viene con".
create table public.option_groups (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete cascade,
  product_id bigint not null,
  name extensions.citext not null,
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
  constraint option_groups_max_check check (max_select is null or max_select >= min_select),
  constraint option_groups_name_length_check check (char_length(name) <= 200)
);

comment on column public.option_groups.max_select is
  'Máximo de opciones seleccionables del grupo; null = sin límite. min_select 0 = opcional, >=1 = obligatorio.';

create table public.options (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete cascade,
  option_group_id bigint not null,
  name extensions.citext not null,
  price_delta numeric(10,2) not null default 0,
  is_default boolean not null default false,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  constraint options_id_business_key unique (id, business_id),
  constraint options_option_group_name_key unique (business_id, option_group_id, name),
  constraint options_option_group_business_fk
    foreign key (option_group_id, business_id)
    references public.option_groups (id, business_id)
    on delete cascade,
  constraint options_price_check check (price_delta >= -9999999.99),
  constraint options_name_length_check check (char_length(name) <= 200)
);

create table public.business_hours (
  business_id bigint not null references public.businesses(id) on delete cascade,
  day_of_week integer not null,
  opens_at time not null,
  closes_at time not null,
  constraint business_hours_pkey primary key (business_id, day_of_week, opens_at),
  constraint business_hours_day_check check (day_of_week between 0 and 6),
  constraint business_hours_time_check check (opens_at <> closes_at)
);

comment on table public.business_hours is
  'Intervalos semanales de atención: una fila = un turno. day_of_week 0=domingo … 6=sábado y es el día de inicio; closes_at < opens_at cruza medianoche. Horas locales del negocio (sin timezone). Día sin filas = cerrado; negocio sin filas = sin horarios publicados.';
comment on column public.business_hours.day_of_week is
  'Convención JS Date.getDay(): 0=domingo … 6=sábado, igual que promotions.days y packages/core/src/days.ts.';

-- ── Helpers internos de autorización (schema NO expuesto al API) ──
-- Fuente única del predicado de membresía y del gate panel_access_enabled.
-- SECURITY DEFINER con chequeo explícito de auth.uid() adentro; solo authenticated
-- puede ejecutarlos y `private` no está en los schemas expuestos de PostgREST.
create schema if not exists private;

create or replace function private.is_member(p_business_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_memberships
    where user_id = (select auth.uid()) and business_id = p_business_id
  );
$$;

create or replace function private.can_manage(p_business_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_member(p_business_id)
     and exists (
       select 1 from public.businesses b
       where b.id = p_business_id and b.panel_access_enabled
     );
$$;

revoke all on function private.is_member(bigint) from public, anon, authenticated;
revoke all on function private.can_manage(bigint) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_member(bigint) to authenticated;
grant execute on function private.can_manage(bigint) to authenticated;

-- Visibilidad pública de una promoción (solo un booleano; no expone datos).
-- La promo es pública si está activa, tiene al menos un item y todos sus items
-- cuelgan de presentación/producto/categoría activos (categoría nula permitida).
-- No evalúa is_available: la disponibilidad la interpreta el sitio.
create or replace function private.promotion_is_public(p_promotion_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.promotions p
    where p.id = p_promotion_id
      and p.is_active
      and exists (
        select 1
        from public.promotion_items pi
        where pi.promotion_id = p.id
          and pi.business_id = p.business_id
      )
      and not exists (
        select 1
        from public.promotion_items pi
        join public.presentations pn
          on pn.id = pi.presentation_id and pn.business_id = pi.business_id
        join public.products pr
          on pr.id = pn.product_id and pr.business_id = pn.business_id
        left join public.categories c
          on c.id = pr.category_id and c.business_id = pr.business_id
        where pi.promotion_id = p.id
          and pi.business_id = p.business_id
          and (
            not pn.is_active
            or not pr.is_active
            or (pr.category_id is not null and (c.id is null or not c.is_active))
          )
      )
  );
$$;

revoke all on function private.promotion_is_public(bigint) from public, anon, authenticated;
grant execute on function private.promotion_is_public(bigint) to anon;
grant usage on schema private to anon;

-- Una promoción activa debe conservar al menos un item; se valida al commit
-- (constraint triggers diferidos) para no bloquear el delete+insert del RPC.
create or replace function private.ensure_promotion_has_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'promotions' then
    if new.is_active is false then
      return null;
    end if;
    if not exists (
      select 1
      from public.promotions
      where id = new.id
        and business_id = new.business_id
    ) then
      return null;
    end if;
    if not exists (
      select 1
      from public.promotion_items
      where promotion_id = new.id
        and business_id = new.business_id
    ) then
      raise exception 'Una promoción activa debe incluir al menos una presentación.';
    end if;
    return null;
  end if;

  if tg_op = 'DELETE' then
    if exists (
      select 1
      from public.promotions
      where id = old.promotion_id
        and business_id = old.business_id
        and is_active
    ) and not exists (
      select 1
      from public.promotion_items
      where promotion_id = old.promotion_id
        and business_id = old.business_id
    ) then
      raise exception 'Una promoción activa debe incluir al menos una presentación.';
    end if;
    return null;
  end if;

  if exists (
    select 1
    from public.promotions
    where id = old.promotion_id
      and business_id = old.business_id
      and is_active
  ) and not exists (
    select 1
    from public.promotion_items
    where promotion_id = old.promotion_id
      and business_id = old.business_id
  ) then
    raise exception 'Una promoción activa debe incluir al menos una presentación.';
  end if;

  if new.promotion_id is distinct from old.promotion_id
    and exists (
      select 1
      from public.promotions
      where id = new.promotion_id
        and business_id = new.business_id
        and is_active
    )
    and not exists (
      select 1
      from public.promotion_items
      where promotion_id = new.promotion_id
        and business_id = new.business_id
    )
  then
    raise exception 'Una promoción activa debe incluir al menos una presentación.';
  end if;

  return null;
end;
$$;

revoke all on function private.ensure_promotion_has_items() from public, anon, authenticated;

-- ── Orden del catálogo ─────────────────────────────────
-- El orden es estado derivado: la DB lo asigna al insertar (al final) y la RPC
-- al reordenar. Sin unique a propósito: al borrar una categoría sus productos
-- pasan a category_id null y podrían colisionar en ese scope.
create or replace function private.set_category_sort_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select coalesce(max(sort_order), -1) + 1
    into new.sort_order
    from public.categories
   where business_id = new.business_id;
  return new;
end;
$$;

create or replace function private.set_product_sort_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select coalesce(max(sort_order), -1) + 1
    into new.sort_order
    from public.products
   where business_id = new.business_id
     and category_id is not distinct from new.category_id;
  return new;
end;
$$;

create trigger categories_set_sort_order
  before insert on public.categories
  for each row execute function private.set_category_sort_order();

create trigger products_set_sort_order
  before insert on public.products
  for each row execute function private.set_product_sort_order();

create trigger products_category_move_sort_order
  before update of category_id on public.products
  for each row
  when (new.category_id is distinct from old.category_id)
  execute function private.set_product_sort_order();

-- ── RLS: habilitada en TODAS las tablas ────────────────
alter table public.businesses enable row level security;
alter table public.business_memberships enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.presentations enable row level security;
alter table public.promotions enable row level security;
alter table public.promotion_items enable row level security;
alter table public.option_groups enable row level security;
alter table public.options enable row level security;
alter table public.business_hours enable row level security;

-- Tenants: lectura pública del negocio + solo miembros
create policy "businesses public read" on public.businesses
  for select to anon using (true);

create policy "members read own business" on public.businesses
  for select to authenticated
  using (private.is_member(id));

create policy "users read own memberships" on public.business_memberships
  for select to authenticated
  using (user_id = (select auth.uid()));

-- El acceso a la gestión requiere panel_access_enabled (lo controla el operador vía ops).
-- El tenant solo puede escribir las columnas de identidad pública (name, whatsapp, instagram, logo_path, address, locality): ver el REVOKE + GRANT por columnas más abajo.
create policy "members update own business" on public.businesses
  for update to authenticated
  using (private.can_manage(id))
  with check (private.is_member(id));

-- Los default privileges de Supabase conceden UPDATE a nivel tabla a `authenticated`.
-- Los privilegios de Postgres son aditivos: un GRANT por columna no quita el de tabla,
-- hay que REVOCAR primero para que el grant por columnas sea realmente restrictivo.
revoke insert, delete, truncate, references, trigger, maintain
  on public.businesses from authenticated;
revoke update on public.businesses from authenticated;
grant update (name, whatsapp, instagram, logo_path, address, locality, delivery_fee, delivery_fee_enabled) on public.businesses to authenticated;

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
create policy "catalog public read active" on public.presentations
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
  for select to anon using (private.promotion_is_public(id));
create policy "promotion items public read active promotion" on public.promotion_items
  for select to anon using (private.promotion_is_public(promotion_id));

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
      where g.id = option_group_id and g.is_active and p.is_active
        and (p.category_id is null or exists (
          select 1 from public.categories c where c.id = p.category_id and c.is_active
        ))
    )
  );

-- Catálogo: gestión completa por miembros del negocio (con panel habilitado)
create policy "members manage own categories" on public.categories
  for all to authenticated
  using (private.can_manage(business_id))
  with check (private.can_manage(business_id));

create policy "members manage own products" on public.products
  for all to authenticated
  using (private.can_manage(business_id))
  with check (private.can_manage(business_id));

create policy "members manage own presentations" on public.presentations
  for all to authenticated
  using (private.can_manage(business_id))
  with check (private.can_manage(business_id));

create policy "members manage own promotions" on public.promotions
  for all to authenticated
  using (private.can_manage(business_id))
  with check (private.can_manage(business_id));

create policy "members manage own promotion items" on public.promotion_items
  for all to authenticated
  using (private.can_manage(business_id))
  with check (private.can_manage(business_id));

create policy "members manage own option groups" on public.option_groups
  for all to authenticated
  using (private.can_manage(business_id))
  with check (private.can_manage(business_id));

create policy "members manage own options" on public.options
  for all to authenticated
  using (private.can_manage(business_id))
  with check (private.can_manage(business_id));

-- Horarios: lectura pública (igual que el catálogo) y gestión por miembros.
create policy "hours public read" on public.business_hours
  for select to anon using (true);

create policy "members manage own hours" on public.business_hours
  for all to authenticated
  using (private.can_manage(business_id))
  with check (private.can_manage(business_id));

-- Integridad diferida: una promo activa no puede quedar sin items al commit.
create constraint trigger promotions_require_items
  after insert or update of is_active on public.promotions
  deferrable initially deferred
  for each row
  execute function private.ensure_promotion_has_items();

create constraint trigger promotion_items_require_items
  after delete or update of promotion_id on public.promotion_items
  deferrable initially deferred
  for each row
  execute function private.ensure_promotion_has_items();

-- ── Grants: least privilege para anon ──────────────────
-- anon SOLO lee columnas públicas del negocio (no panel_access_* ni timestamps).
-- `site_url` está incluida: es la URL pública del sitio (ver comentario de
-- columna) y el preflight de deploy la lee con la publishable key
-- (scripts/deploy.mjs).
-- IMPORTANTE: `slug` (y `id`) DEBEN permanecer — el cron externo de keep-alive
-- hace GET /rest/v1/businesses?select=slug&limit=1. No quitarlos.
revoke select on public.businesses from anon;
grant select (id, name, slug, whatsapp, instagram, logo_path, address, locality, delivery_fee, delivery_fee_enabled, site_url)
  on public.businesses to anon;

-- anon nunca escribe (RLS ya lo bloquea; esto es defensa en profundidad).
revoke insert, update, delete, truncate, references, trigger, maintain
  on all tables in schema public from anon;
-- authenticated gestiona su catálogo (DML), pero no necesita privilegios adyacentes.
-- TRUNCATE no está sujeto a RLS: no se conserva.
revoke truncate, references, trigger, maintain
  on all tables in schema public from authenticated;

-- ── Índices ────────────────────────────────────────────
create index business_memberships_business_id_idx on public.business_memberships (business_id);
create index categories_business_sort_order_idx on public.categories (business_id, sort_order);
create index products_business_category_sort_order_idx on public.products (business_id, category_id, sort_order);
create index products_category_id_idx on public.products (category_id);
create index presentations_product_id_idx on public.presentations (product_id);
create index promotion_items_business_id_idx on public.promotion_items (business_id);
create index promotion_items_presentation_id_idx on public.promotion_items (presentation_id);
create index option_groups_product_id_idx on public.option_groups (product_id);
create index options_option_group_id_idx on public.options (option_group_id);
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
  delete from public.presentations where business_id = p_business_id;
  delete from public.products where business_id = p_business_id;
  delete from public.categories where business_id = p_business_id;
  delete from public.business_hours where business_id = p_business_id;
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
  if p_is_active and jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'Una promoción activa debe incluir al menos una presentación.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as item
    where jsonb_typeof(item->'presentation_id') is distinct from 'number'
       or jsonb_typeof(item->'quantity') is distinct from 'number'
       or case
            when jsonb_typeof(item->'presentation_id') = 'number'
              then (item->>'presentation_id')::numeric <= 0
                or (item->>'presentation_id')::numeric <> trunc((item->>'presentation_id')::numeric)
                or (item->>'presentation_id')::numeric > 9223372036854775807
            else false
          end
       or case
            when jsonb_typeof(item->'quantity') = 'number'
              then (item->>'quantity')::numeric <= 0
                or (item->>'quantity')::numeric <> trunc((item->>'quantity')::numeric)
                or (item->>'quantity')::numeric > 2147483647
            else false
          end
  ) then
    raise exception 'Cada item debe incluir presentation_id y una cantidad entera mayor a 0.';
  end if;

  if exists (
    select 1
    from (
      select sum((item->>'quantity')::numeric) as total
      from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as item
      group by (item->>'presentation_id')::numeric
    ) grouped
    where grouped.total > 2147483647
  ) then
    raise exception 'Cada item debe incluir presentation_id y una cantidad entera mayor a 0.';
  end if;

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

  insert into public.promotion_items (promotion_id, presentation_id, quantity, business_id)
  select v_id, presentation_id, sum(quantity)::int, p_business_id
  from (
    select (item->>'presentation_id')::bigint as presentation_id,
           (item->>'quantity')::int as quantity
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as item
  ) s
  group by presentation_id;

  return v_id;
end;
$$;

revoke all on function public.save_promotion(bigint, bigint, text, text, integer[], numeric, boolean, boolean, jsonb) from public, anon;
grant execute on function public.save_promotion(bigint, bigint, text, text, integer[], numeric, boolean, boolean, jsonb) to authenticated;

-- ── Guardado transaccional de horarios (admin) ────────
-- Reemplaza la semana completa del negocio. Payload: array de
-- { day_of_week, opens_at, closes_at }; null/'null'/[] borra todos.
-- Los intervalos se comparan semiabiertos sobre la línea de tiempo semanal
-- (desplazamientos ±10080 min cubren el cruce sábado→domingo).
create or replace function public.save_business_hours(
  p_business_id bigint,
  p_hours jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_hours jsonb;
  v_item jsonb;
begin
  if not coalesce(private.can_manage(p_business_id), false) then
    raise exception 'No tenés permiso para editar los horarios de este negocio.';
  end if;

  if p_hours is null or jsonb_typeof(p_hours) = 'null' then
    v_hours := '[]'::jsonb;
  elsif jsonb_typeof(p_hours) <> 'array' then
    raise exception 'Los horarios deben ser una lista.';
  else
    v_hours := p_hours;
  end if;

  for v_item in select value from jsonb_array_elements(v_hours)
  loop
    if (
      case
        when jsonb_typeof(v_item->'day_of_week') = 'number' then
          (v_item->>'day_of_week')::numeric between 0 and 6
          and (v_item->>'day_of_week')::numeric = trunc((v_item->>'day_of_week')::numeric)
        else false
      end
    ) is not true then
      raise exception 'Día inválido: usá valores de 0 (domingo) a 6 (sábado).';
    end if;

    if not coalesce(
         jsonb_typeof(v_item->'opens_at') = 'string'
         and (v_item->>'opens_at') ~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$'
         and jsonb_typeof(v_item->'closes_at') = 'string'
         and (v_item->>'closes_at') ~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$',
         false
       ) then
      raise exception 'Horario inválido: usá el formato HH:MM.';
    end if;

    if (v_item->>'opens_at')::time = (v_item->>'closes_at')::time then
      raise exception 'El inicio y el fin de un turno no pueden ser iguales.';
    end if;
  end loop;

  if exists (
    with spans as (
      select
        (item->>'day_of_week')::numeric::integer as day_of_week,
        extract(epoch from (item->>'opens_at')::time) / 60 as opens_min,
        extract(
          epoch from ((item->>'closes_at')::time - (item->>'opens_at')::time)
        ) / 60 as duration_min
      from jsonb_array_elements(v_hours) as item
    ), expanded as (
      select
        row_number() over () as idx,
        day_of_week * 1440 + opens_min as start_min,
        day_of_week * 1440 + opens_min + ((duration_min + 1440) % 1440) as end_min
      from spans
    )
    select 1
    from expanded a
    join expanded b on a.idx < b.idx
    cross join (values (-10080), (0), (10080)) as shifts(minutes)
    where a.start_min < b.end_min + shifts.minutes
      and b.start_min + shifts.minutes < a.end_min
  ) then
    raise exception 'Hay horarios superpuestos: revisá los turnos que cruzan medianoche.';
  end if;

  delete from public.business_hours where business_id = p_business_id;

  insert into public.business_hours (business_id, day_of_week, opens_at, closes_at)
  select
    p_business_id,
    (item->>'day_of_week')::numeric::integer,
    (item->>'opens_at')::time,
    (item->>'closes_at')::time
  from jsonb_array_elements(v_hours) as item;
end;
$$;

revoke all on function public.save_business_hours(bigint, jsonb) from public, anon;
grant execute on function public.save_business_hours(bigint, jsonb) to authenticated;

-- ── Orden del catálogo: RPCs ───────────────────────────
-- Reordenan/densifican el scope completo (0..N-1) en una transacción. El cliente
-- manda solo el ítem y su índice destino; nunca manda el array completo.
-- normalize_product_order densifica por el orden actual (p_by_name false) o reordena
-- alfabéticamente (true; se usa tras borrar una categoría).
create or replace function public.reorder_category(
  p_category_id bigint,
  p_target_index integer
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_business_id bigint;
  v_ids bigint[];
  v_len integer;
  v_index integer;
begin
  select business_id into v_business_id
    from public.categories
   where id = p_category_id;
  if v_business_id is null then
    raise exception 'Categoría inexistente o sin permiso';
  end if;

  perform 1 from public.categories where business_id = v_business_id for update;
  select array_agg(id order by sort_order, name) into v_ids
    from public.categories
   where business_id = v_business_id;

  v_ids := array_remove(v_ids, p_category_id);
  v_len := coalesce(array_length(v_ids, 1), 0);
  v_index := greatest(0, least(p_target_index, v_len));
  v_ids := v_ids[1:v_index] || p_category_id || v_ids[(v_index + 1):v_len];

  update public.categories c
     set sort_order = ordered.ord - 1
    from unnest(v_ids) with ordinality as ordered(id, ord)
   where c.id = ordered.id;
end;
$$;

create or replace function public.reorder_product(
  p_product_id bigint,
  p_target_index integer
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_business_id bigint;
  v_category_id bigint;
  v_ids bigint[];
  v_len integer;
  v_index integer;
begin
  select business_id, category_id
    into v_business_id, v_category_id
    from public.products
   where id = p_product_id;
  if v_business_id is null then
    raise exception 'Producto inexistente o sin permiso';
  end if;

  perform 1 from public.products
   where business_id = v_business_id
     and category_id is not distinct from v_category_id
   for update;
  select array_agg(id order by sort_order, name) into v_ids
    from public.products
   where business_id = v_business_id
     and category_id is not distinct from v_category_id;

  v_ids := array_remove(v_ids, p_product_id);
  v_len := coalesce(array_length(v_ids, 1), 0);
  v_index := greatest(0, least(p_target_index, v_len));
  v_ids := v_ids[1:v_index] || p_product_id || v_ids[(v_index + 1):v_len];

  update public.products p
     set sort_order = ordered.ord - 1
    from unnest(v_ids) with ordinality as ordered(id, ord)
   where p.id = ordered.id;
end;
$$;

create or replace function public.normalize_product_order(
  p_business_id bigint,
  p_category_id bigint,
  p_by_name boolean default false
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_by_name then
    with locked as (
      select id, name
        from public.products
       where business_id = p_business_id
         and category_id is not distinct from p_category_id
       for update
    ), ordered as (
      select id, row_number() over (order by name) - 1 as new_sort_order
        from locked
    )
    update public.products p
       set sort_order = ordered.new_sort_order
      from ordered
     where p.id = ordered.id;
  else
    with locked as (
      select id, sort_order, name
        from public.products
       where business_id = p_business_id
         and category_id is not distinct from p_category_id
       for update
    ), ordered as (
      select id, row_number() over (order by sort_order, name) - 1 as new_sort_order
        from locked
    )
    update public.products p
       set sort_order = ordered.new_sort_order
      from ordered
     where p.id = ordered.id;
  end if;
end;
$$;

revoke all on function public.reorder_category(bigint, integer) from public, anon;
revoke all on function public.reorder_product(bigint, integer) from public, anon;
revoke all on function public.normalize_product_order(bigint, bigint, boolean) from public, anon;
grant execute on function public.reorder_category(bigint, integer) to authenticated;
grant execute on function public.reorder_product(bigint, integer) to authenticated;
grant execute on function public.normalize_product_order(bigint, bigint, boolean) to authenticated;

-- ── Imágenes (Storage) ─────────────────────────────
-- Bucket público. Límites del bucket = frontera real
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 2097152,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- RLS Storage: solo miembros del negocio escriben/borran en SU carpeta.
-- Sin policy UPDATE a propósito: los uploads van siempre a un UUID nuevo
-- (reemplazo = borrar el viejo + insertar el nuevo) → evita el gotcha del upsert.
drop policy if exists "product images insert own business" on storage.objects;
create policy "product images insert own business"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and array_length(storage.foldername(name), 1) >= 2
    and private.can_manage((storage.foldername(name))[1]::bigint)
  );

drop policy if exists "product images delete own business" on storage.objects;
create policy "product images delete own business"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and private.can_manage((storage.foldername(name))[1]::bigint)
  );

drop policy if exists "product images select own business" on storage.objects;
create policy "product images select own business"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'product-images'
    and private.is_member((storage.foldername(name))[1]::bigint)
  );

-- ── Edición de precios en masa (admin) ────────────────
-- Aplica en bloque los precios ya calculados y previsualizados por el panel.
-- Los precios llegan como [{id, price}] (enteros). El UPDATE set-based, el
-- guard business_id y row_count ≠ N con raise hacen la operación
-- all-or-nothing: si alguna fila no se alcanza (RLS, inexistente, borrada)
-- se revierte todo. Lista vacía: no-op (la UI no puede enviarla; Aplicar
-- exige ≥1 fila seleccionada).
create or replace function public.bulk_update_prices(
  p_business_id bigint,
  p_items jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Los precios deben enviarse como una lista.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as item
    where jsonb_typeof(item->'id') is distinct from 'number'
       or jsonb_typeof(item->'price') is distinct from 'number'
       or case
            when jsonb_typeof(item->'id') = 'number'
              then (item->>'id')::numeric <= 0
                or (item->>'id')::numeric <> trunc((item->>'id')::numeric)
                or (item->>'id')::numeric > 9223372036854775807
            else false
          end
       or case
            when jsonb_typeof(item->'price') = 'number'
              then (item->>'price')::numeric < 0
                or (item->>'price')::numeric <> trunc((item->>'price')::numeric)
                or (item->>'price')::numeric > 99999999
            else false
          end
  ) then
    raise exception 'Cada item debe incluir un id y un precio entero entre 0 y 99.999.999.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as item
    group by (item->>'id')::numeric
    having count(*) > 1
  ) then
    raise exception 'Cada presentación puede aparecer una sola vez en la lista.';
  end if;

  update public.presentations as p
     set price = items.price
    from (
      select item.id, item.price
        from jsonb_to_recordset(p_items) as item(id bigint, price numeric)
    ) as items
   where p.id = items.id
     and p.business_id = p_business_id;

  get diagnostics v_count = row_count;

  if v_count <> jsonb_array_length(p_items) then
    raise exception 'No se pudo aplicar el cambio: % de % presentaciones ya no existen o no son accesibles. Recargá la página y volvé a intentar.',
      jsonb_array_length(p_items) - v_count, jsonb_array_length(p_items);
  end if;
end;
$$;

revoke all on function public.bulk_update_prices(bigint, jsonb) from public, anon;
grant execute on function public.bulk_update_prices(bigint, jsonb) to authenticated;

-- ── Guardrail: cuotas por negocio (defensa del free tier) ─────
-- Fusible anti-degeneración: acota el volumen de filas del catálogo que puede
-- crear un negocio, para que ninguno degrade los recursos compartidos del free
-- tier (500 MB de DB → proyecto read-only). Sin planes/tiers: cuotas generosas
-- (~10-50× el uso normal de un bodegón). El check corre al COMMIT (constraint
-- trigger diferido): el snapshot del commit ve todo lo commiteado (dos INSERT
-- concurrentes del mismo negocio bajo READ COMMITTED no se ven entre sí) y
-- pg_advisory_xact_lock(business_id) serializa los writers del negocio →
-- límite exacto. Cuenta el catálogo completo (activo + oculto: contar solo lo
-- activo habilitaría "ocultar para esconder filas") y aplica a todos los
-- roles, sin excepciones (incluido ops/service key).
create or replace function private.assert_row_quota(
  p_business_id bigint,
  p_table text,
  p_limit integer,
  p_label text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count bigint;
begin
  perform pg_advisory_xact_lock(p_business_id);
  execute format('select count(*) from public.%I where business_id = $1', p_table)
    into v_count
    using p_business_id;
  if v_count > p_limit then
    raise exception 'Límite de % % alcanzado para el negocio %.',
      p_limit, p_label, p_business_id
      using errcode = 'check_violation';
  end if;
end;
$$;

-- Dispatcher por tabla: el case es la whitelist (p_table solo sale de acá).
create or replace function private.enforce_row_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'categories' then
    perform private.assert_row_quota(new.business_id, 'categories', 100, 'categorías');
  elsif tg_table_name = 'products' then
    perform private.assert_row_quota(new.business_id, 'products', 1000, 'productos');
  elsif tg_table_name = 'presentations' then
    perform private.assert_row_quota(new.business_id, 'presentations', 3000, 'presentaciones');
  elsif tg_table_name = 'promotions' then
    perform private.assert_row_quota(new.business_id, 'promotions', 200, 'promociones');
  elsif tg_table_name = 'promotion_items' then
    perform private.assert_row_quota(new.business_id, 'promotion_items', 2000, 'items de promoción');
  elsif tg_table_name = 'option_groups' then
    perform private.assert_row_quota(new.business_id, 'option_groups', 2000, 'grupos de opciones');
  elsif tg_table_name = 'options' then
    perform private.assert_row_quota(new.business_id, 'options', 8000, 'opciones');
  elsif tg_table_name = 'business_hours' then
    perform private.assert_row_quota(new.business_id, 'business_hours', 30, 'horarios');
  else
    -- fail-loud: un trigger agregado sin cuota debe romper visible.
    raise exception 'Tabla % sin cuota definida.', tg_table_name;
  end if;
  return null;
end;
$$;

-- Nadie las ejecuta directo (las disparan los triggers): mismo patrón que
-- ensure_promotion_has_items, sin grants.
revoke all on function private.assert_row_quota(bigint, text, integer, text) from public, anon, authenticated;
revoke all on function private.enforce_row_quota() from public, anon, authenticated;

-- INSERT: constraint trigger diferido → el check ve el snapshot del commit.
create constraint trigger categories_quota_insert
  after insert on public.categories
  deferrable initially deferred
  for each row execute function private.enforce_row_quota();

create constraint trigger products_quota_insert
  after insert on public.products
  deferrable initially deferred
  for each row execute function private.enforce_row_quota();

create constraint trigger presentations_quota_insert
  after insert on public.presentations
  deferrable initially deferred
  for each row execute function private.enforce_row_quota();

create constraint trigger promotions_quota_insert
  after insert on public.promotions
  deferrable initially deferred
  for each row execute function private.enforce_row_quota();

create constraint trigger promotion_items_quota_insert
  after insert on public.promotion_items
  deferrable initially deferred
  for each row execute function private.enforce_row_quota();

create constraint trigger option_groups_quota_insert
  after insert on public.option_groups
  deferrable initially deferred
  for each row execute function private.enforce_row_quota();

create constraint trigger options_quota_insert
  after insert on public.options
  deferrable initially deferred
  for each row execute function private.enforce_row_quota();

create constraint trigger business_hours_quota_insert
  after insert on public.business_hours
  deferrable initially deferred
  for each row execute function private.enforce_row_quota();

-- Re-parenting: cuenta el negocio destino (new.business_id). Un update sin
-- cambio de business_id no dispara la cuota (cláusula when). No es diferido:
-- falla en la statement.
create trigger categories_quota_update
  after update of business_id on public.categories
  for each row
  when (old.business_id is distinct from new.business_id)
  execute function private.enforce_row_quota();

create trigger products_quota_update
  after update of business_id on public.products
  for each row
  when (old.business_id is distinct from new.business_id)
  execute function private.enforce_row_quota();

create trigger presentations_quota_update
  after update of business_id on public.presentations
  for each row
  when (old.business_id is distinct from new.business_id)
  execute function private.enforce_row_quota();

create trigger promotions_quota_update
  after update of business_id on public.promotions
  for each row
  when (old.business_id is distinct from new.business_id)
  execute function private.enforce_row_quota();

create trigger promotion_items_quota_update
  after update of business_id on public.promotion_items
  for each row
  when (old.business_id is distinct from new.business_id)
  execute function private.enforce_row_quota();

create trigger option_groups_quota_update
  after update of business_id on public.option_groups
  for each row
  when (old.business_id is distinct from new.business_id)
  execute function private.enforce_row_quota();

create trigger options_quota_update
  after update of business_id on public.options
  for each row
  when (old.business_id is distinct from new.business_id)
  execute function private.enforce_row_quota();

create trigger business_hours_quota_update
  after update of business_id on public.business_hours
  for each row
  when (old.business_id is distinct from new.business_id)
  execute function private.enforce_row_quota();

-- ── Guardrail: cuota de imágenes (Storage) ─────
-- Cuota por carpeta del bucket product-images: 500 objetos por negocio, con el
-- mismo patrón de carpeta que la RLS existente ((storage.foldername(name))[1]).
-- Toca el esquema de sistema de Supabase (frágil ante upgrades de plataforma):
-- etapa separada, validada en local antes de activar. El error salta en la
-- statement (trigger común, no constraint): PostgREST lo propaga igual.
create or replace function private.assert_image_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business_id bigint;
  v_count bigint;
begin
  v_business_id := (storage.foldername(new.name))[1]::bigint;
  perform pg_advisory_xact_lock(v_business_id);
  select count(*) into v_count
    from storage.objects
   where bucket_id = 'product-images'
     and (storage.foldername(name))[1] = v_business_id::text;
  if v_count > 500 then
    raise exception 'Límite de 500 imágenes alcanzado para el negocio %.', v_business_id
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

revoke all on function private.assert_image_quota() from public, anon, authenticated;

-- Trigger común (no constraint): el error salta en la statement.
create trigger product_images_quota_insert
  after insert on storage.objects
  for each row
  when (new.bucket_id = 'product-images')
  execute function private.assert_image_quota();

-- ── Marcador "Recomendado de la casa" (products) ───────
-- Apéndice 2026-12-01: señal de venta curada a mano por el dueño (el sistema
-- no procesa pedidos, no hay data para derivar nada). Default false: los
-- productos existentes no quedan marcados. Sin RLS ni grants nuevos: la
-- columna es pública por diseño y los grants de tabla ya la cubren.
alter table public.products
  add column is_recommended boolean not null default false;

comment on column public.products.is_recommended is
  'Marcador "Recomendado de la casa": señal de venta curada a mano. El sitio la muestra (estrella junto al nombre) solo en productos vendibles.';
