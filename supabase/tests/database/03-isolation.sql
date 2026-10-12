begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(14);

-- ── Setup (como superusuario, sin RLS) ────────────────────────────────
insert into auth.users (id, instance_id, aud, role, email)
values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.dev'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@test.dev');

insert into public.businesses (id, name, slug) overriding system value
values (1, 'Negocio A', 'neg-a'),
       (2, 'Negocio B', 'neg-b');

insert into public.business_memberships (user_id, business_id)
values
  ('00000000-0000-0000-0000-0000000000a1', 1),
  ('00000000-0000-0000-0000-0000000000b1', 2);

insert into public.categories (id, business_id, name, is_active, is_available) overriding system value
values (1, 1, 'Cat A', true, true),
       (2, 2, 'Cat B', true, true);

-- ── Como miembro de A ─────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select is(
  (select count(*)::int from public.categories where business_id = 2),
  0,
  'A no ve categorías de B'
);

select is(
  (select count(*)::int from public.categories where business_id = 1),
  1,
  'A ve sus propias categorías'
);

select is(
  (select count(*)::int from public.businesses where id = 2),
  0,
  'A no ve el negocio B'
);

select lives_ok(
  $$ insert into public.categories (business_id, name) values (1, 'Nueva A') $$,
  'A puede insertar en su negocio'
);

select throws_ok(
  $$ insert into public.categories (business_id, name) values (2, 'Intruso') $$,
  '42501',
  'A no puede insertar en el negocio B'
);

select is(
  (with u as (
     update public.categories set name = 'Hack' where business_id = 2 returning 1
   ) select count(*)::int from u),
  0,
  'A no puede actualizar categorías de B'
);

select is(
  (with d as (
     delete from public.categories where business_id = 2 returning 1
   ) select count(*)::int from d),
  0,
  'A no puede borrar categorías de B'
);

-- ── Privilegios de escritura del miembro (H1/H2) ──────────────────────
select throws_ok(
  $$ update public.businesses set panel_access_until = '2099-01-01' where id = 1 $$,
  '42501',
  'A no puede autoextenderse el cobro del panel'
);

select throws_ok(
  $$ update public.businesses set slug = 'otro-slug' where id = 1 $$,
  '42501',
  'A no puede cambiar el slug (identidad pública)'
);

select lives_ok(
  $$ update public.businesses set whatsapp = '+5491100000000' where id = 1 $$,
  'A sí puede actualizar las columnas de identidad pública'
);

select is(
  has_table_privilege('anon', 'public.businesses', 'TRUNCATE'),
  false,
  'anon no conserva TRUNCATE'
);

select is(
  has_table_privilege('authenticated', 'public.businesses', 'TRUNCATE'),
  false,
  'authenticated no conserva TRUNCATE'
);

-- ── Como miembro de B ─────────────────────────────────────────────────
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select is(
  (select count(*)::int from public.categories where business_id = 1),
  0,
  'B no ve categorías de A'
);

select throws_ok(
  $$ insert into public.categories (business_id, name) values (1, 'Intruso') $$,
  '42501',
  'B no puede insertar en el negocio A'
);

select * from finish();
rollback;
