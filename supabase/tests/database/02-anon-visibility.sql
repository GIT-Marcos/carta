begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(5);

-- ── Setup (como superusuario, sin RLS) ────────────────────────────────
-- Negocio A con catálogo que cubre la cadena de visibilidad.
insert into public.businesses (id, name, slug) overriding system value
values (1, 'Negocio A', 'neg-a');

insert into public.categories (id, business_id, name, is_active, is_available) overriding system value
values (1, 1, 'Cat Activa', true, true),
       (2, 1, 'Cat Inactiva', false, false);

insert into public.products (id, business_id, category_id, name, is_active, is_available) overriding system value
values (1, 1, 1, 'P1 activo / cat activa', true, true),
       (2, 1, 2, 'P2 activo / cat inactiva', true, true),
       (3, 1, null, 'P3 sin categoria', true, true),
       (4, 1, 1, 'P4 inactivo', false, false);

insert into public.variants (id, business_id, product_id, name, unit, price, is_active, is_available) overriding system value
values (1, 1, 1, 'V1', 'unidad', 100, true, true),
       (2, 1, 2, 'V2', 'unidad', 100, true, true),
       (3, 1, 4, 'V3', 'unidad', 100, true, true);

insert into public.promotions (id, business_id, name, days, price, is_active, is_available) overriding system value
values (1, 1, 'Promo activa', '{}', 250, true, true),
       (2, 1, 'Promo inactiva', '{}', 250, false, false);

insert into public.promotion_items (promotion_id, variant_id, quantity, business_id)
values (1, 1, 2, 1),
       (2, 1, 2, 1);

-- ── Visibilidad anon ──────────────────────────────────────────────────
set local role anon;

select is(
  (select count(*)::int from public.categories),
  1,
  'anon ve solo la categoría activa'
);

-- Activos y (sin categoría o con categoría activa): P1 y P3.
select is(
  (select count(*)::int from public.products),
  2,
  'anon ve solo productos activos con categoría activa o sin categoría'
);

-- Variante activa + producto activo + categoría del producto activa o nula: solo V1.
select is(
  (select count(*)::int from public.variants),
  1,
  'anon ve solo variantes visibles por la cadena completa'
);

select is(
  (select count(*)::int from public.promotions),
  1,
  'anon ve solo la promoción activa'
);

select is(
  (select count(*)::int from public.promotion_items),
  1,
  'anon ve solo items de promociones activas'
);

select * from finish();
rollback;
