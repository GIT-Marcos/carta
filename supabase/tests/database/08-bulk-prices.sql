begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(18);

-- ── Setup (como superusuario, sin RLS) ────────────────────────────────
insert into auth.users (id, instance_id, aud, role, email)
values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'prices-a@test.dev'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'prices-b@test.dev');

insert into public.businesses (id, name, slug) overriding system value
values (20, 'Negocio Precios A', 'neg-precios-a'),
       (21, 'Negocio Precios B', 'neg-precios-b');

insert into public.business_memberships (user_id, business_id)
values
  ('00000000-0000-0000-0000-0000000000e1', 20),
  ('00000000-0000-0000-0000-0000000000e2', 21);

insert into public.products (id, business_id, name) overriding system value
values (200, 20, 'Prod Precios A'),
       (210, 21, 'Prod Precios B');

insert into public.presentations (id, business_id, product_id, name, price) overriding system value
values (2000, 20, 200, 'Chica', 100),
       (2001, 20, 200, 'Grande', 200),
       (2100, 21, 210, 'Unica', 300);

-- ── Privilegios y seguridad (3 asserts) ───────────────────────────────
select is(
  has_function_privilege('authenticated', 'public.bulk_update_prices(bigint,jsonb)', 'EXECUTE'),
  true,
  'authenticated puede ejecutar bulk_update_prices'
);

select is(
  has_function_privilege('anon', 'public.bulk_update_prices(bigint,jsonb)', 'EXECUTE'),
  false,
  'anon no puede ejecutar bulk_update_prices'
);

select is(
  (select not prosecdef
   from pg_proc
   where oid = 'public.bulk_update_prices(bigint,jsonb)'::regprocedure),
  true,
  'bulk_update_prices es security invoker'
);

-- ── Como miembro de A ─────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';

-- ── Happy path (2 asserts) ────────────────────────────────────────────
select lives_ok(
  $$ select public.bulk_update_prices(
       20,
       '[{"id":2000,"price":150},{"id":2001,"price":250}]'::jsonb
     ) $$,
  'el RPC aplica varios precios del propio negocio'
);

select is(
  (select string_agg(format('%s=%s', id, price::int), ',' order by id)
   from public.presentations
   where business_id = 20 and id in (2000, 2001)),
  '2000=150,2001=250',
  'los precios quedan actualizados'
);

-- ── All-or-nothing y aislamiento (2 asserts) ──────────────────────────
select throws_ok(
  $$ select public.bulk_update_prices(
       20,
       '[{"id":2000,"price":999},{"id":2100,"price":999}]'::jsonb
     ) $$,
  'P0001',
  'No se pudo aplicar el cambio: 1 de 2 presentaciones ya no existen o no son accesibles. Recargá la página y volvé a intentar.',
  'el RPC rechaza una presentación de otro negocio'
);

select is(
  (select string_agg(format('%s=%s', id, price::int), ',' order by id)
   from public.presentations
   where business_id = 20 and id in (2000, 2001)),
  '2000=150,2001=250',
  'el rechazo no deja cambios parciales'
);

-- ── Validación del payload (5 asserts) ────────────────────────────────
select throws_ok(
  $$ select public.bulk_update_prices(20, '{}'::jsonb) $$,
  'P0001',
  'Los precios deben enviarse como una lista.',
  'el RPC rechaza un payload que no es un array'
);

select throws_ok(
  $$ select public.bulk_update_prices(20, '[{"id":2000}]'::jsonb) $$,
  'P0001',
  'Cada item debe incluir un id y un precio entero entre 0 y 99.999.999.',
  'el RPC rechaza un item sin precio'
);

select throws_ok(
  $$ select public.bulk_update_prices(20, '[{"id":2000,"price":-1}]'::jsonb) $$,
  'P0001',
  'Cada item debe incluir un id y un precio entero entre 0 y 99.999.999.',
  'el RPC rechaza un precio negativo'
);

select throws_ok(
  $$ select public.bulk_update_prices(20, '[{"id":2000,"price":1.5}]'::jsonb) $$,
  'P0001',
  'Cada item debe incluir un id y un precio entero entre 0 y 99.999.999.',
  'el RPC rechaza un precio fraccionario'
);

select throws_ok(
  $$ select public.bulk_update_prices(
       20,
       '[{"id":2000,"price":1},{"id":2000,"price":2}]'::jsonb
     ) $$,
  'P0001',
  'Cada presentación puede aparecer una sola vez en la lista.',
  'el RPC rechaza ids duplicados'
);

-- ── Lista vacía y límites (6 asserts) ─────────────────────────────────
select lives_ok(
  $$ select public.bulk_update_prices(20, '[]'::jsonb) $$,
  'el RPC acepta una lista vacía como no-op'
);

select is(
  (select string_agg(format('%s=%s', id, price::int), ',' order by id)
   from public.presentations
   where business_id = 20 and id in (2000, 2001)),
  '2000=150,2001=250',
  'la lista vacía no modifica los precios'
);

select lives_ok(
  $$ select public.bulk_update_prices(
       20,
       '[{"id":2000,"price":0},{"id":2001,"price":99999999}]'::jsonb
     ) $$,
  'el RPC acepta los extremos 0 y 99.999.999'
);

select is(
  (select string_agg(format('%s=%s', id, price::int), ',' order by id)
   from public.presentations
   where business_id = 20 and id in (2000, 2001)),
  '2000=0,2001=99999999',
  'los precios de los extremos quedan aplicados'
);

select throws_ok(
  $$ select public.bulk_update_prices(20, '[{"id":2000,"price":100000000}]'::jsonb) $$,
  'P0001',
  'Cada item debe incluir un id y un precio entero entre 0 y 99.999.999.',
  'el RPC rechaza un precio por encima del máximo'
);

select is(
  (select price::int from public.presentations where id = 2000),
  0,
  'el rechazo por máximo no modifica el precio'
);

reset role;

select * from finish();
rollback;
