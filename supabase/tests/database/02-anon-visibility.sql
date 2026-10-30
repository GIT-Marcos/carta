begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(10);

-- ── Setup (como superusuario, sin RLS) ────────────────────────────────
-- Negocio A con catálogo que cubre la cadena de visibilidad.
insert into public.businesses (id, name, slug) overriding system value
values (1, 'Negocio A', 'neg-a');

insert into public.categories (id, business_id, name, is_active, is_available) overriding system value
values (1, 1, 'Cat Activa', true, true),
       (2, 1, 'Cat Inactiva', false, false),
       (3, 1, 'Cat Activa no disponible', true, false);

insert into public.products (id, business_id, category_id, name, is_active, is_available) overriding system value
values (1, 1, 1, 'P1 activo / cat activa', true, true),
       (2, 1, 2, 'P2 activo / cat inactiva', true, true),
       (3, 1, null, 'P3 sin categoria', true, true),
       (4, 1, 1, 'P4 inactivo', false, false),
       (5, 1, 3, 'P5 activo / cat activa no disponible', true, true);

insert into public.presentations (id, business_id, product_id, name, price, is_active, is_available) overriding system value
values (1, 1, 1, 'V1', 100, true, true),
       (2, 1, 2, 'V2', 100, true, true),
       (3, 1, 4, 'V3', 100, true, true),
       (4, 1, 1, 'V4', 100, false, false),
       (5, 1, 1, 'V5', 100, true, false),
       (6, 1, 5, 'V6', 100, true, true),
       (7, 1, 3, 'V7', 100, true, true);

insert into public.promotions (id, business_id, name, days, price, is_active, is_available) overriding system value
values (1, 1, 'Promo activa', '{}', 250, true, true),
       (2, 1, 'Promo inactiva', '{}', 250, false, false),
       (3, 1, 'Promo con producto en categoria inactiva', '{}', 250, true, true),
       (4, 1, 'Promo con producto inactivo', '{}', 250, true, true),
       (5, 1, 'Promo con presentación inactiva', '{}', 250, true, true),
       (6, 1, 'Promo con presentación no disponible', '{}', 250, true, true),
       (7, 1, 'Promo activa vacia', '{}', 250, true, true),
       (8, 1, 'Promo con categoria activa no disponible', '{}', 250, true, true),
       (9, 1, 'Promo mixta con presentación inactiva', '{}', 250, true, true),
       (10, 1, 'Promo con producto sin categoria', '{}', 250, true, true);

-- La Promo 7 activa vacía simula datos existentes: el trigger diferido no se
-- ejecuta porque el archivo termina en rollback (sin set constraints all immediate).
insert into public.promotion_items (promotion_id, presentation_id, quantity, business_id)
values (1, 1, 2, 1),
       (2, 1, 2, 1),
       (3, 2, 1, 1),
       (4, 3, 1, 1),
       (5, 4, 1, 1),
       (6, 5, 1, 1),
       (8, 6, 1, 1),
       (9, 1, 1, 1),
       (9, 4, 1, 1),
       (10, 7, 1, 1);

-- ── Visibilidad anon ──────────────────────────────────────────────────
set local role anon;

select is(
  (select count(*)::int from public.categories),
  2,
  'anon ve solo las categorías activas'
);

-- Activos y (sin categoría o con categoría activa): P1, P3 y P5.
select is(
  (select count(*)::int from public.products),
  3,
  'anon ve solo productos activos con categoría activa o sin categoría'
);

-- Presentación activa + producto activo + categoría del producto activa o nula: V1, V5, V6 y V7.
select is(
  (select count(*)::int from public.presentations),
  4,
  'anon ve solo presentaciones visibles por la cadena completa'
);

-- Visibles: Promo 1 (V1), Promo 6 (V5 no disponible pero visible),
-- Promo 8 (V6 en categoría activa no disponible) y Promo 10 (V7 sin categoría).
select is(
  (select count(*)::int from public.promotions),
  4,
  'anon ve solo promociones públicas con items visibles'
);

select is(
  (select count(*)::int from public.promotion_items),
  4,
  'anon ve solo items de promociones públicas'
);

select is(
  (select count(*)::int from public.promotions where id = 6),
  1,
  'anon ve una promo con componente visible pero no disponible'
);

select is(
  (select count(*)::int from public.promotions where id in (8, 10)),
  2,
  'una categoría activa no disponible o la falta de categoría no ocultan la promo'
);

select is(
  (select count(*)::int from public.promotions where id in (3, 4, 5, 7, 9)),
  0,
  'anon no ve promos con componentes ocultos, vacías o inactivas'
);

select is(
  (select count(*)::int from public.promotion_items where promotion_id in (3, 4, 5, 7, 9)),
  0,
  'anon no ve items de promociones no públicas'
);

select is(
  (select count(*)::int from public.promotion_items where promotion_id in (8, 10)),
  2,
  'anon ve los items de promos públicas, incluidas las de producto sin categoría'
);

select * from finish();
rollback;
