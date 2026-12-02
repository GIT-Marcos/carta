begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink;
set search_path = public, extensions;

-- dblink se conecta por la IP del contenedor con password (scram): en el stack
-- local el rol postgres no es superusuario y dblink (PG 18) exige a los
-- no-superusuarios credenciales usadas de verdad por el server. El socket
-- local (peer/trust) no cuenta como credencial. `supabase test db` es local.
do $$
begin
  perform set_config(
    'carta.dblink_connstr',
    format('dbname=postgres user=postgres password=postgres host=%s port=5432', inet_server_addr()),
    true
  );
end $$;

-- 31 asserts: 1 privilegios + 8 wiring + 1 check wiring + 2 horarios exactos
-- + 3 categorías exactas + 4 violaciones + 9 carrera dblink + 2 re-parenting
-- + 1 limpieza del negocio 50 commiteado vía dblink.
select plan(31);

-- ── Setup (como superusuario, sin RLS; los triggers aplican igual) ────
-- Solo 30 y 40: el negocio 50 lo crea y commitea la conexión dblink c1
-- (los inserts remotos de la carrera referencian su FK; un padre
-- no-commiteado de esta transacción colgaría el chequeo RI de c1/c2).
insert into public.businesses (id, name, slug) overriding system value
values (30, 'Negocio Cuotas A', 'neg-cuotas-a'),
       (40, 'Negocio Cuotas B', 'neg-cuotas-b');

-- ── Privilegios (1 assert) ────────────────────────────────────────────
-- anon/authenticated tienen USAGE sobre private (grants de la migración),
-- así que false significa "sin EXECUTE", no "sin visibilidad del schema".
select is(
  has_function_privilege('anon', 'private.assert_row_quota(bigint,text,integer,text)', 'EXECUTE')
    or has_function_privilege('authenticated', 'private.assert_row_quota(bigint,text,integer,text)', 'EXECUTE'),
  false,
  'assert_row_quota no es ejecutable por clientes del API'
);

-- ── Wiring de los 8 triggers (8 asserts, negocio 40) ──────────────────
select lives_ok(
  $$ insert into public.categories (business_id, name) values (40, 'C40') $$,
  'el insert de categorías dispara su cuota sin error'
);

select lives_ok(
  $$ insert into public.products (business_id, name) values (40, 'P40') $$,
  'el insert de productos dispara su cuota sin error'
);

select lives_ok(
  $$ insert into public.presentations (business_id, product_id, name, price)
     values (40, (select id from public.products where business_id = 40), 'P40-1', 100) $$,
  'el insert de presentaciones dispara su cuota sin error'
);

-- Promo inactiva: no exige items (is_active false corta el trigger de integridad).
select lives_ok(
  $$ insert into public.promotions (business_id, name, price, is_active, is_available)
     values (40, 'PR40', 100, false, false) $$,
  'el insert de promociones dispara su cuota sin error'
);

select lives_ok(
  $$ insert into public.promotion_items (promotion_id, presentation_id, quantity, business_id)
     values ((select id from public.promotions where business_id = 40),
             (select id from public.presentations where business_id = 40), 1, 40) $$,
  'el insert de promotion_items dispara su cuota sin error'
);

select lives_ok(
  $$ insert into public.option_groups (business_id, product_id, name)
     values (40, (select id from public.products where business_id = 40), 'G40') $$,
  'el insert de option_groups dispara su cuota sin error'
);

select lives_ok(
  $$ insert into public.options (business_id, option_group_id, name)
     values (40, (select id from public.option_groups where business_id = 40), 'O40') $$,
  'el insert de options dispara su cuota sin error'
);

select lives_ok(
  $$ insert into public.business_hours (business_id, day_of_week, opens_at, closes_at)
     values (40, 0, '09:00', '18:00') $$,
  'el insert de business_hours dispara su cuota sin error'
);

-- Fuerza los 8 checks diferidos: 1 fila por tabla pasa.
select lives_ok(
  $$ set constraints all immediate $$,
  'los 8 checks diferidos pasan con 1 fila por tabla'
);

-- El modo IMMEDIATE persiste por el resto de la transacción: se vuelve a
-- deferred para que los inserts violadores de la sección siguiente encolen
-- silencio y sean los throws_ok(set constraints all immediate) quienes
-- disparen el check. No quitar esta línea.
set constraints all deferred;

-- ── Límite exacto business_hours (2 asserts) ──────────────────────────
select lives_ok(
  $$ insert into public.business_hours (business_id, day_of_week, opens_at, closes_at)
     select 30, 0, make_time(g/2, (g%2)*30, 0), '18:00' from generate_series(0,29) g $$,
  'insertar exactamente 30 horarios pasa (cuota exacta)'
);

select lives_ok(
  $$ set constraints all immediate $$,
  '30 horarios ≤ cuota de 30 pasa el check al forzarlo'
);

set constraints all deferred;

-- ── Límite exacto categories (3 asserts) ──────────────────────────────
select lives_ok(
  $$ insert into public.categories (business_id, name, is_active, is_available)
     select 30, 'C-'||g, true, true from generate_series(1,99) g $$,
  'insertar 99 categorías pasa'
);

select lives_ok(
  $$ insert into public.categories (business_id, name, is_active, is_available)
     values (30, 'C-oculta', false, false) $$,
  'la categoría oculta 100 cuenta y pasa (cuota exacta)'
);

select lives_ok(
  $$ set constraints all immediate $$,
  '100 categorías ≤ cuota de 100 pasa el check al forzarlo'
);

set constraints all deferred;

-- ── Violaciones al final (4 asserts) ──────────────────────────────────
-- El orden importa: ningún set constraints all immediate posterior puede
-- encontrar un constraint ya violado.
insert into public.business_hours (business_id, day_of_week, opens_at, closes_at)
values (30, 0, '15:00', '18:00');

select throws_ok(
  $$ set constraints all immediate $$,
  '23514',
  'Límite de 30 horarios alcanzado para el negocio 30.',
  'la fila 31 de horarios supera la cuota con errcode y mensaje del trigger'
);

select lives_ok(
  $$ delete from public.business_hours where business_id = 30 and opens_at = '15:00' $$,
  'borrar antes del commit libera la cuota de horarios'
);

insert into public.categories (business_id, name, is_active, is_available)
values (30, 'C-101', true, true);

select throws_ok(
  $$ set constraints all immediate $$,
  '23514',
  'Límite de 100 categorías alcanzado para el negocio 30.',
  'la fila 101 de categorías supera la cuota con errcode y mensaje del trigger'
);

select lives_ok(
  $$ delete from public.categories where business_id = 30 and name = 'C-101' $$,
  'borrar antes del commit libera la cuota de categorías'
);

-- ── Carrera concurrente con dblink (9 asserts, negocio 50) ────────────
-- El check diferido corre al COMMIT con snapshot fresco: c2 commitea la fila
-- 101 porque ve 100 ≤ 100, y el commit de c1 (insertada antes) ve 101 > 100.
select lives_ok(
  $$ select dblink_connect('c1', current_setting('carta.dblink_connstr')) $$,
  'conexión dblink c1 abierta'
);

select lives_ok(
  $$ select dblink_connect('c2', current_setting('carta.dblink_connstr')) $$,
  'conexión dblink c2 abierta'
);

-- Setup commiteado desde c1: crea el negocio 50 (padre de las FKs de la
-- carrera) y sus 99 categorías. Las conexiones externas no ven lo
-- no-commiteado de la transacción del test.
select lives_ok(
  $s$ select dblink_exec('c1',
        $$ insert into public.businesses (id, name, slug) overriding system value
           values (50, 'Negocio Cuotas C', 'neg-cuotas-c');
           insert into public.categories (business_id, name, is_active, is_available)
           select 50, 'Q-'||g, true, true from generate_series(1,99) g;
           commit; $$) $s$,
  'c1 commitea el negocio 50 y sus 99 categorías'
);

-- c1 deja una fila pendiente: transacción abierta, check diferido sin correr.
select lives_ok(
  $s$ select dblink_exec('c1',
        $$ begin; insert into public.categories (business_id, name, is_active, is_available)
           values (50, 'Q-100', true, true); $$) $s$,
  'c1 inserta la fila 100 sin commitear'
);

-- c2 commitea: su check diferido corre al commit con snapshot fresco
-- (99 commiteadas + la suya = 100 ≤ 100) y el advisory lock está libre.
select lives_ok(
  $s$ select dblink_exec('c2',
        $$ begin; insert into public.categories (business_id, name, is_active, is_available)
           values (50, 'Q-101', true, true); commit; $$) $s$,
  'c2 commitea la fila 101 porque su check diferido ve 100 ≤ 100'
);

-- El commit de c1 ve las 99 + la fila de c2 (commiteada) + la suya = 101 > 100.
select throws_ok(
  $$ select dblink_exec('c1','commit') $$,
  '23514',
  'Límite de 100 categorías alcanzado para el negocio 50.',
  'el commit de c1 falla: el check diferido con snapshot fresco ve 101 > 100'
);

-- c1 quedó revertida por el commit fallido; el conteo final respeta la cuota.
select is(
  (select count(*) from public.categories where business_id = 50)::text,
  '100',
  'el negocio 50 termina con exactamente 100 categorías'
);

-- ── Re-parenting (2 asserts) ──────────────────────────────────────────
-- El negocio 50 quedó en cuota exacta (100). Insert libre en el negocio 40
-- (con 1 categoría, sin productos: nada más requerido) para moverla después.
insert into public.categories (business_id, name) values (40, 'C-move');

-- El trigger UPDATE (no diferido) falla en la statement.
select throws_ok(
  $$ update public.categories set business_id = 50
     where business_id = 40 and name = 'C-move' $$,
  '23514',
  'Límite de 100 categorías alcanzado para el negocio 50.',
  're-parenting hacia un negocio en cuota falla en la statement'
);

select lives_ok(
  $$ update public.categories set is_available = is_available where business_id = 40 $$,
  'un update sin cambio de business_id no dispara la cuota'
);

-- ── Limpieza (1 assert) ───────────────────────────────────────────────
-- El negocio 50 se creó vía dblink y quedó commiteado: el rollback local no
-- lo borra. Antes de desconectar, c1 lo elimina (el cascade borra las 100
-- categorías); las filas no-commiteadas de 30/40 no se ven ni se tocan.
select lives_ok(
  $s$ select dblink_exec('c1',
        $$ rollback; delete from public.businesses where id = 50; $$) $s$,
  'la limpieza por dblink borra el negocio 50 con sus categorías'
);

select lives_ok(
  $$ select dblink_disconnect('c1') $$,
  'conexión c1 cerrada'
);

select lives_ok(
  $$ select dblink_disconnect('c2') $$,
  'conexión c2 cerrada'
);

select * from finish();
rollback;
