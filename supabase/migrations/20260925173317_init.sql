-- Entidades mínimas + RLS — Fase 0 (remote-only)
create table public.businesses (
  id bigint generated always as identity primary key,
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.business_memberships (
  user_id uuid not null references auth.users(id) on delete cascade,
  business_id bigint not null references public.businesses(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, business_id)
);

alter table public.businesses enable row level security;
alter table public.business_memberships enable row level security;

-- Solo los miembros de un negocio leen ese negocio
create policy "members read own business"
  on public.businesses for select
  to authenticated
  using (id in (
    select business_id from public.business_memberships
    where user_id = (select auth.uid())
  ));

-- Cada usuario solo ve sus propias memberships
create policy "users read own memberships"
  on public.business_memberships for select
  to authenticated
  using (user_id = (select auth.uid()));

create index business_memberships_user_id_idx on public.business_memberships (user_id);
create index business_memberships_business_id_idx on public.business_memberships (business_id);
