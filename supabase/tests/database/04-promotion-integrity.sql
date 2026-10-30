begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(22);

-- ── Setup (como superusuario, sin RLS) ────────────────────────────────
insert into auth.users (id, instance_id, aud, role, email)
values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'promos@test.dev');

insert into public.businesses (id, name, slug) overriding system value
values (10, 'Negocio Promos', 'neg-promos'),
       (11, 'Negocio Borrar', 'neg-borrar');

insert into public.business_memberships (user_id, business_id)
values ('00000000-0000-0000-0000-0000000000c1', 10);

insert into public.categories (id, business_id, name, is_active, is_available) overriding system value
values (100, 10, 'Cat Promos', true, true),
       (110, 11, 'Cat Borrar', true, true);

insert into public.products (id, business_id, category_id, name, is_active, is_available) overriding system value
values (1000, 10, 100, 'Prod Promos', true, true),
       (1100, 11, 110, 'Prod Borrar', true, true);

insert into public.presentations (id, business_id, product_id, name, price, is_active, is_available) overriding system value
values (10000, 10, 1000, 'Chica', 100, true, true),
       (10001, 10, 1000, 'Grande', 150, true, true),
       (10002, 10, 1000, 'Especial', 200, true, true),
       (11000, 11, 1100, 'Unica', 100, true, true);

-- Promociones creadas inactivas con sus items y luego activadas.
insert into public.promotions (id, business_id, name, days, price, is_active, is_available) overriding system value
values (1, 10, 'Borrador activo vacio', '{}', 100, false, false),
       (2, 10, 'Promo con item', '{}', 100, false, false),
       (3, 10, 'Promo origen', '{}', 100, false, false),
       (4, 10, 'Promo destino', '{}', 100, false, false),
       (5, 11, 'Promo borrar negocio', '{}', 100, false, false);

select setval(pg_get_serial_sequence('public.promotions', 'id'),
              (select max(id) from public.promotions));

insert into public.promotion_items (promotion_id, presentation_id, quantity, business_id)
values (2, 10000, 2, 10),
       (3, 10001, 1, 10),
       (4, 10002, 1, 10),
       (5, 11000, 1, 11);

update public.promotions
set is_active = true, is_available = true
where id in (2, 3, 4, 5);

-- ── Privilegios y seguridad (4 asserts) ───────────────────────────────
select is(
  has_schema_privilege('anon', 'private', 'USAGE'),
  true,
  'anon tiene usage sobre el schema private'
);

select is(
  has_function_privilege('anon', 'private.promotion_is_public(bigint)', 'EXECUTE')
    and not has_function_privilege('anon', 'private.is_member(bigint)', 'EXECUTE')
    and not has_function_privilege('anon', 'private.can_manage(bigint)', 'EXECUTE'),
  true,
  'anon ejecuta promotion_is_public y no los helpers de autorización'
);

select is(
  (select prosecdef and provolatile = 's'
   from pg_proc
   where oid = 'private.promotion_is_public(bigint)'::regprocedure),
  true,
  'promotion_is_public es security definer y stable'
);

select is(
  (select not prosecdef
   from pg_proc
   where oid = 'public.save_promotion(bigint,bigint,text,text,integer[],numeric,boolean,boolean,jsonb)'::regprocedure)
    and has_function_privilege(
      'authenticated',
      'public.save_promotion(bigint,bigint,text,text,integer[],numeric,boolean,boolean,jsonb)',
      'EXECUTE'
    )
    and not has_function_privilege(
      'anon',
      'public.save_promotion(bigint,bigint,text,text,integer[],numeric,boolean,boolean,jsonb)',
      'EXECUTE'
    ),
  true,
  'save_promotion es security invoker y conserva sus grants'
);

-- ── Trigger diferido (6 asserts) ──────────────────────────────────────
set constraints all immediate;

select throws_ok(
  $$ insert into public.promotions (business_id, name, days, price, is_active, is_available)
     values (10, 'Activa vacia insert', '{}', 100, true, true) $$,
  'P0001',
  'Una promoción activa debe incluir al menos una presentación.',
  'insertar una promo activa vacía falla'
);

select throws_ok(
  $$ update public.promotions set is_active = true where id = 1 $$,
  'P0001',
  'Una promoción activa debe incluir al menos una presentación.',
  'activar una promo vacía falla'
);

select throws_ok(
  $$ delete from public.promotion_items where promotion_id = 2 $$,
  'P0001',
  'Una promoción activa debe incluir al menos una presentación.',
  'borrar el último item de una promo activa falla'
);

select throws_ok(
  $$ update public.promotion_items set promotion_id = 4 where promotion_id = 3 $$,
  'P0001',
  'Una promoción activa debe incluir al menos una presentación.',
  'mover el último item de una promo activa falla'
);

select lives_ok(
  $$ delete from public.promotions where id = 4 $$,
  'borrar una promo con items no la bloquea el trigger'
);

-- El borrado de negocio usa delete_business (items → promos → catálogo): con
-- constraints diferidos, como en producción, el check final ve el padre borrado.
set constraints all deferred;

select lives_ok(
  $$ select public.delete_business(11) $$,
  'borrar un negocio con promos e items no lo bloquea el trigger'
);

select lives_ok(
  $$ set constraints all immediate $$,
  'el check diferido posterior al borrado del negocio pasa'
);

-- ── RPC save_promotion (12 asserts) ───────────────────────────────────
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
set constraints all deferred;

select throws_ok(
  $$ select public.save_promotion(
       null, 10, 'RPC activa vacia', null, '{}'::integer[], 100, true, true, '[]'::jsonb
     ) $$,
  'P0001',
  'Una promoción activa debe incluir al menos una presentación.',
  'el RPC rechaza una promo activa vacía'
);

select throws_ok(
  $$ select public.save_promotion(
       null, 10, 'RPC cantidad cero', null, '{}'::integer[], 100, true, true,
       '[{"presentation_id":10000,"quantity":0}]'::jsonb
     ) $$,
  'P0001',
  'Cada item debe incluir presentation_id y una cantidad entera mayor a 0.',
  'el RPC rechaza cantidad 0'
);

select throws_ok(
  $$ select public.save_promotion(
       null, 10, 'RPC cantidad negativa', null, '{}'::integer[], 100, true, true,
       '[{"presentation_id":10000,"quantity":-1}]'::jsonb
     ) $$,
  'P0001',
  'Cada item debe incluir presentation_id y una cantidad entera mayor a 0.',
  'el RPC rechaza cantidad negativa'
);

select throws_ok(
  $$ select public.save_promotion(
       null, 10, 'RPC cantidad fraccionaria', null, '{}'::integer[], 100, true, true,
       '[{"presentation_id":10000,"quantity":1.5}]'::jsonb
     ) $$,
  'P0001',
  'Cada item debe incluir presentation_id y una cantidad entera mayor a 0.',
  'el RPC rechaza cantidad fraccionaria'
);

select throws_ok(
  $$ select public.save_promotion(
       null, 10, 'RPC cantidad nula', null, '{}'::integer[], 100, true, true,
       '[{"presentation_id":10000,"quantity":null}]'::jsonb
     ) $$,
  'P0001',
  'Cada item debe incluir presentation_id y una cantidad entera mayor a 0.',
  'el RPC rechaza cantidad nula'
);

select throws_ok(
  $$ select public.save_promotion(
       null, 10, 'RPC presentación nula', null, '{}'::integer[], 100, true, true,
       '[{"presentation_id":null,"quantity":1}]'::jsonb
     ) $$,
  'P0001',
  'Cada item debe incluir presentation_id y una cantidad entera mayor a 0.',
  'el RPC rechaza presentation_id nulo'
);

select lives_ok(
  $$ select public.save_promotion(
       null, 10, 'Promo duplicados', null, '{}'::integer[], 100, true, true,
       '[{"presentation_id":10000,"quantity":2},{"presentation_id":10000,"quantity":3}]'::jsonb
     ) $$,
  'el RPC guarda duplicados sin error de PK'
);

set constraints all immediate;

select is(
  (select format('%s/%s', count(*), coalesce(sum(quantity), 0))
   from public.promotion_items
   where promotion_id = (
     select id from public.promotions where business_id = 10 and name = 'Promo duplicados'
   )),
  '1/5',
  'los duplicados quedan como un solo item con la cantidad sumada'
);

set constraints all deferred;

select lives_ok(
  $$ select public.save_promotion(
       (select id from public.promotions where business_id = 10 and name = 'Promo duplicados'),
       10, 'Promo duplicados', null, '{}'::integer[], 100, true, true,
       '[{"presentation_id":10001,"quantity":2}]'::jsonb
     ) $$,
  'el RPC edita una promo existente con items'
);

select lives_ok(
  $$ set constraints all immediate $$,
  'el delete+insert del RPC pasa el trigger diferido'
);

set constraints all deferred;

select lives_ok(
  $$ select public.save_promotion(
       null, 10, 'Promo borrador', null, '{}'::integer[], 100, false, false, '[]'::jsonb
     ) $$,
  'el RPC guarda una promo inactiva vacía como borrador'
);

select * from finish();
rollback;
