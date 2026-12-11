-- Seed manual del negocio demo (escaparate "Pizzería Napoli").
--
-- Target: public.businesses.slug = 'negocio-demo'. Es idempotente: upsert por claves naturales.
--
-- No se auto-ejecuta: no es supabase/seed.sql, no está en [db.seed] y
-- `supabase start`/`supabase db reset` no lo aplican.
--
-- Ejecución:
--   psql "<SESSION_POOLER_URL>" --single-transaction -v ON_ERROR_STOP=1 \
--     -f supabase/seeds/negocio-demo.sql
-- o pegar el bloque DO completo en MCP/SQL editor.
--
-- Prohibido `supabase db reset --remote`. Si se aplica sobre la base local de
-- pgTAP, correr `supabase db reset` antes de `npm run test:db`.
--
-- Fotos de producto y logo: manuales desde el panel. El insert los deja null y
-- el update no incluye image_path ni logo_path, así que re-ejecutar no las pisa.

do $$
declare
  v_business_id bigint;
  v_promo_combo bigint;
  v_promo_empanadas bigint;
  v_promo_familiar bigint;
  v_promo_cerveza bigint;
begin
  -- ── Negocio ────────────────────────────────────────────
  -- site_url y logo_path solo se setean en el alta; el update no los toca.
  -- address/locality completan el demo solo si están vacías: re-ejecutar el
  -- seed no pisa lo cargado desde el panel (misma razón que site_url).
  insert into public.businesses (slug, name, whatsapp, instagram, site_url, address, locality)
  values (
    'negocio-demo',
    'Pizzería Napoli',
    '+5491122334455',
    'clientedemo',
    'https://rapicarta-demo.pages.dev',
    'Av. Ejemplo 1234',
    'Buenos Aires'
  )
  on conflict (slug) do update
  set name = excluded.name,
      whatsapp = excluded.whatsapp,
      instagram = excluded.instagram,
      address = coalesce(public.businesses.address, excluded.address),
      locality = coalesce(public.businesses.locality, excluded.locality)
  returning id into v_business_id;

  -- ── Categorías ─────────────────────────────────────────
  -- Sin sort_order: el trigger de insert lo asigna y el pase final lo fija.
  insert into public.categories (
    business_id, name, description, is_active, is_available
  )
  select
    v_business_id, c.name, c.description, true, true
  from (values
    ('Entradas', 'Para empezar: opciones para compartir o individuales.'),
    ('Pizzas', 'Pizzas de masa artesanal, al molde y a la piedra.'),
    ('Empanadas', 'Empanadas caseras por unidad, media docena o docena.'),
    ('Platos', 'Milanesas, hamburguesas y pollo para quienes buscan algo más que pizza.'),
    ('Bebidas', 'Bebidas para acompañar el pedido.'),
    ('Postres', 'Postres caseros para cerrar la mesa.')
  ) as c(name, description)
  on conflict (business_id, name) do update
  set description = excluded.description,
      is_active = excluded.is_active,
      is_available = excluded.is_available;

  -- ── Productos ──────────────────────────────────────────
  -- image_path y sort_order quedan fuera: la foto es manual y el orden va en
  -- el pase final. Tags y alérgenos solo de las listas válidas.
  insert into public.products (
    business_id, category_id, name, description, dietary_tags, allergens,
    is_active, is_available, is_recommended
  )
  select
    v_business_id, c.id, p.name, p.description, p.dietary_tags, p.allergens,
    true, true, p.is_recommended
  from (values
    ('Entradas', 'Provoleta',
     'Provoleta a la parrilla con orégano, aceite de oliva y pan de campo.',
     array['vegetariano']::text[], array['gluten', 'lacteos']::text[], true),
    ('Entradas', 'Bastones de muzzarella',
     'Bastones de muzzarella rebozados, fritos y con salsa de tomate.',
     array['vegetariano']::text[], array['gluten', 'lacteos', 'huevo']::text[], false),
    ('Entradas', 'Papas rústicas con cheddar y panceta',
     'Papas rústicas con cheddar fundido y panceta crocante.',
     array[]::text[], array['lacteos']::text[], false),
    ('Pizzas', 'Muzzarella',
     'Salsa de tomate, muzzarella y orégano sobre masa artesanal.',
     array['vegetariano']::text[], array['gluten', 'lacteos']::text[], true),
    ('Pizzas', 'Napolitana',
     'Salsa de tomate, muzzarella, rodajas de tomate y ajo.',
     array['vegetariano']::text[], array['gluten', 'lacteos']::text[], false),
    ('Pizzas', 'Fugazzeta',
     'Muzzarella y cebolla caramelizada con un toque de orégano.',
     array['vegetariano']::text[], array['gluten', 'lacteos']::text[], false),
    ('Pizzas', 'Cuatro quesos',
     'Muzzarella, provolone, parmesano y roquefort.',
     array['vegetariano']::text[], array['gluten', 'lacteos']::text[], false),
    ('Pizzas', 'Vegetariana',
     'Muzzarella, morrón asado, cebolla, aceitunas y huevo.',
     array['vegetariano']::text[], array['gluten', 'lacteos', 'huevo']::text[], false),
    ('Pizzas', 'Diavola',
     'Muzzarella, salame picante y ají molido.',
     array['picante']::text[], array['gluten', 'lacteos']::text[], false),
    ('Pizzas', 'Sin TACC',
     'Masa sin TACC, salsa de tomate, muzzarella y orégano.',
     array['sin_tacc', 'vegetariano']::text[], array['lacteos']::text[], false),
    ('Empanadas', 'Carne cortada a cuchillo',
     'Relleno jugoso de carne cortada a cuchillo y condimento de la casa.',
     array[]::text[], array['gluten', 'huevo']::text[], false),
    ('Empanadas', 'Pollo',
     'Pollo desmenuzado con cebolla y morrón.',
     array[]::text[], array['gluten', 'huevo']::text[], false),
    ('Empanadas', 'Jamón y queso',
     'Jamón cocido y muzzarella en masa hojaldrada.',
     array[]::text[], array['gluten', 'lacteos']::text[], false),
    ('Empanadas', 'Humita',
     'Choclo cremoso con cebolla y queso.',
     array['vegetariano']::text[], array['gluten', 'lacteos']::text[], false),
    ('Empanadas', 'Verdura',
     'Espinaca, cebolla y queso en masa casera.',
     array['vegetariano']::text[], array['gluten', 'lacteos']::text[], false),
    ('Bebidas', 'Agua',
     'Agua mineral sin gas, bien fría.',
     array[]::text[], array[]::text[], false),
    ('Bebidas', 'Pepsi',
     'Gaseosa de cola, bien fría.',
     array[]::text[], array[]::text[], false),
    ('Bebidas', 'Sprite',
     'Gaseosa de lima limón, bien fría.',
     array[]::text[], array[]::text[], false),
    ('Bebidas', 'Fanta',
     'Gaseosa de naranja, bien fría.',
     array[]::text[], array[]::text[], false),
    ('Bebidas', 'Cerveza artesanal',
     'Cerveza artesanal rubia de la casa, botella de 500 ml.',
     array[]::text[], array['gluten']::text[], false),
    ('Bebidas', 'Limonada casera',
     'Limonada exprimida al momento con menta y hielo.',
     array['vegano']::text[], array[]::text[], false),
    ('Postres', 'Tiramisú',
     'Tiramisú casero con café, mascarpone y cacao.',
     array['vegetariano']::text[], array['gluten', 'lacteos', 'huevo']::text[], false),
    ('Postres', 'Flan casero',
     'Flan de huevo con caramelo y crema, receta de la casa.',
     array['vegetariano']::text[], array['lacteos', 'huevo']::text[], false),
    ('Postres', 'Helado de almendras',
     'Helado artesanal de almendras tostadas.',
     array['vegetariano']::text[], array['lacteos', 'frutos_secos']::text[], false),
    ('Entradas', 'Rabas',
     'Rabas de calamar rebozadas, con alioli de limón.',
     array[]::text[], array['gluten', 'huevo', 'mariscos']::text[], false),
    ('Entradas', 'Tortilla de papas',
     'Tortilla de papa y cebolla, jugosa por dentro.',
     array['vegetariano']::text[], array['huevo']::text[], false),
    ('Pizzas', 'Calabresa',
     'Muzzarella, salame calabrés y morrón asado.',
     array[]::text[], array['gluten', 'lacteos']::text[], false),
    ('Empanadas', 'Roquefort',
     'Roquefort y cebolla caramelizada en masa casera.',
     array['vegetariano']::text[], array['gluten', 'lacteos']::text[], false),
    ('Bebidas', 'Vino de la casa',
     'Vino tinto de la casa, por copa o botella.',
     array[]::text[], array['sulfitos']::text[], false),
    ('Postres', 'Queso y dulce',
     'Queso fresco con dulce de batata o membrillo.',
     array['vegetariano']::text[], array['lacteos']::text[], true),
    ('Platos', 'Milanesa napolitana con papas',
     'Milanesa de ternera con salsa de tomate, muzzarella y papas fritas.',
     array[]::text[], array['gluten', 'lacteos', 'huevo']::text[], false),
    ('Platos', 'Hamburguesa completa',
     'Medallón de carne, jamón, queso, lechuga, tomate y huevo, con papas.',
     array[]::text[], array['gluten', 'lacteos', 'huevo', 'sesamo']::text[], false),
    ('Platos', 'Pollo al limón con papas',
     'Pollo grillado con salsa de limón y papas rústicas.',
     array[]::text[], array['lacteos']::text[], false)
  ) as p(category_name, name, description, dietary_tags, allergens, is_recommended)
  join public.categories c
    on c.business_id = v_business_id and c.name = p.category_name
  on conflict (business_id, name) do update
  set category_id = excluded.category_id,
      description = excluded.description,
      dietary_tags = excluded.dietary_tags,
      allergens = excluded.allergens,
      is_active = excluded.is_active,
      is_available = excluded.is_available,
      is_recommended = excluded.is_recommended;

  -- ── Presentaciones ─────────────────────────────────────
  -- El sitio las ordena por id: en una base nueva se insertan en el orden del
  -- fixture (position). En una base existente el upsert conserva el orden.
  insert into public.presentations (
    business_id, product_id, name, price, is_active, is_available
  )
  select
    v_business_id, pr.id, x.presentation_name, x.price, true, true
  from (values
    ('Provoleta', 'Para compartir', 11500.00, 1),
    ('Provoleta', 'Individual', 7200.00, 2),
    ('Bastones de muzzarella', 'Para compartir', 10500.00, 3),
    ('Bastones de muzzarella', 'Individual', 6800.00, 4),
    ('Papas rústicas con cheddar y panceta', 'Para compartir', 11900.00, 5),
    ('Papas rústicas con cheddar y panceta', 'Individual', 8200.00, 6),
    ('Rabas', 'Media ración', 10900.00, 7),
    ('Rabas', 'Ración', 15900.00, 8),
    ('Tortilla de papas', 'Porción', 5800.00, 9),
    ('Tortilla de papas', 'Entera', 9800.00, 10),
    ('Muzzarella', 'Individual', 9200.00, 11),
    ('Muzzarella', 'Mediana', 14500.00, 12),
    ('Muzzarella', 'Grande', 19000.00, 13),
    ('Napolitana', 'Individual', 10200.00, 14),
    ('Napolitana', 'Mediana', 16000.00, 15),
    ('Napolitana', 'Grande', 20800.00, 16),
    ('Fugazzeta', 'Individual', 10500.00, 17),
    ('Fugazzeta', 'Mediana', 16500.00, 18),
    ('Fugazzeta', 'Grande', 21500.00, 19),
    ('Cuatro quesos', 'Individual', 11900.00, 20),
    ('Cuatro quesos', 'Mediana', 18200.00, 21),
    ('Cuatro quesos', 'Grande', 23500.00, 22),
    ('Vegetariana', 'Individual', 11200.00, 23),
    ('Vegetariana', 'Mediana', 17200.00, 24),
    ('Vegetariana', 'Grande', 22200.00, 25),
    ('Diavola', 'Individual', 11500.00, 26),
    ('Diavola', 'Mediana', 17800.00, 27),
    ('Diavola', 'Grande', 23000.00, 28),
    ('Sin TACC', 'Individual', 12500.00, 29),
    ('Sin TACC', 'Mediana', 19200.00, 30),
    ('Sin TACC', 'Grande', 24800.00, 31),
    ('Calabresa', 'Individual', 11200.00, 32),
    ('Calabresa', 'Mediana', 17000.00, 33),
    ('Calabresa', 'Grande', 22000.00, 34),
    ('Carne cortada a cuchillo', 'Unidad', 1500.00, 35),
    ('Carne cortada a cuchillo', 'Media docena', 8500.00, 36),
    ('Carne cortada a cuchillo', 'Docena', 16000.00, 37),
    ('Pollo', 'Unidad', 1500.00, 38),
    ('Pollo', 'Media docena', 8500.00, 39),
    ('Pollo', 'Docena', 16000.00, 40),
    ('Jamón y queso', 'Unidad', 1500.00, 41),
    ('Jamón y queso', 'Media docena', 8500.00, 42),
    ('Jamón y queso', 'Docena', 16000.00, 43),
    ('Humita', 'Unidad', 1500.00, 44),
    ('Humita', 'Media docena', 8500.00, 45),
    ('Humita', 'Docena', 16000.00, 46),
    ('Verdura', 'Unidad', 1500.00, 47),
    ('Verdura', 'Media docena', 8500.00, 48),
    ('Verdura', 'Docena', 16000.00, 49),
    ('Roquefort', 'Unidad', 1500.00, 50),
    ('Roquefort', 'Media docena', 8500.00, 51),
    ('Roquefort', 'Docena', 16000.00, 52),
    ('Milanesa napolitana con papas', 'Individual', 12900.00, 53),
    ('Milanesa napolitana con papas', 'Para compartir', 21900.00, 54),
    ('Hamburguesa completa', 'Simple', 10500.00, 55),
    ('Hamburguesa completa', 'Doble', 13500.00, 56),
    ('Pollo al limón con papas', 'Individual', 12500.00, 57),
    ('Pollo al limón con papas', 'Para compartir', 21500.00, 58),
    ('Pepsi', '500 ml', 2800.00, 59),
    ('Pepsi', '1,5 L', 4200.00, 60),
    ('Sprite', '500 ml', 2800.00, 61),
    ('Sprite', '1,5 L', 4200.00, 62),
    ('Fanta', '500 ml', 2800.00, 63),
    ('Fanta', '1,5 L', 4200.00, 64),
    ('Agua', '500 ml', 2200.00, 65),
    ('Cerveza artesanal', 'Botella', 5800.00, 66),
    ('Limonada casera', '1 L', 4800.00, 67),
    ('Vino de la casa', 'Copa', 4500.00, 68),
    ('Vino de la casa', 'Botella', 12500.00, 69),
    ('Tiramisú', 'Porción', 5200.00, 70),
    ('Tiramisú', '1/4 kg', 12000.00, 71),
    ('Tiramisú', '1/2 kg', 22000.00, 72),
    ('Flan casero', 'Porción', 3800.00, 73),
    ('Flan casero', '1/4 kg', 8500.00, 74),
    ('Flan casero', '1/2 kg', 16000.00, 75),
    ('Helado de almendras', 'Porción', 5500.00, 76),
    ('Helado de almendras', '1/4 kg', 12500.00, 77),
    ('Helado de almendras', '1/2 kg', 23000.00, 78),
    ('Queso y dulce', 'Porción', 4500.00, 79),
    ('Queso y dulce', 'Tabla', 8000.00, 80)
  ) as x(product_name, presentation_name, price, position)
  join public.products pr
    on pr.business_id = v_business_id and pr.name = x.product_name
  order by x.position
  on conflict (business_id, product_id, name) do update
  set price = excluded.price,
      is_active = excluded.is_active,
      is_available = excluded.is_available;

  -- ── Grupos de opciones ─────────────────────────────────
  -- Personalización en tres pizzas: Muzzarella, Napolitana y Fugazzeta.
  insert into public.option_groups (
    business_id, product_id, name, min_select, max_select, sort_order, is_active
  )
  select
    v_business_id, pr.id, g.name, g.min_select, g.max_select, g.sort_order, true
  from (values
    ('Muzzarella', 'Agregados', 0, 3, 0),
    ('Muzzarella', 'Sin ingredientes', 0, null, 1),
    ('Napolitana', 'Agregados', 0, 3, 0),
    ('Napolitana', 'Sin ingredientes', 0, null, 1),
    ('Fugazzeta', 'Agregados', 0, 3, 0),
    ('Fugazzeta', 'Sin ingredientes', 0, null, 1)
  ) as g(product_name, name, min_select, max_select, sort_order)
  join public.products pr
    on pr.business_id = v_business_id and pr.name = g.product_name
  on conflict (business_id, product_id, name) do update
  set min_select = excluded.min_select,
      max_select = excluded.max_select,
      sort_order = excluded.sort_order,
      is_active = excluded.is_active;

  -- ── Opciones ───────────────────────────────────────────
  -- Agregados con precio > 0; quitar ingredientes con precio 0.
  insert into public.options (
    business_id, option_group_id, name, price_delta, is_default, sort_order,
    is_active
  )
  select
    v_business_id, g.id, o.name, o.price_delta, false, o.sort_order, true
  from (values
    ('Muzzarella', 'Agregados', 'Extra muzzarella', 1400.00, 0),
    ('Muzzarella', 'Agregados', 'Jamón', 1000.00, 1),
    ('Muzzarella', 'Agregados', 'Morrón asado', 800.00, 2),
    ('Muzzarella', 'Agregados', 'Aceitunas', 700.00, 3),
    ('Muzzarella', 'Agregados', 'Huevo duro', 600.00, 4),
    ('Muzzarella', 'Sin ingredientes', 'Sin queso', 0.00, 0),
    ('Muzzarella', 'Sin ingredientes', 'Sin orégano', 0.00, 1),
    ('Napolitana', 'Agregados', 'Extra muzzarella', 1400.00, 0),
    ('Napolitana', 'Agregados', 'Jamón', 1000.00, 1),
    ('Napolitana', 'Agregados', 'Morrón asado', 800.00, 2),
    ('Napolitana', 'Agregados', 'Aceitunas', 700.00, 3),
    ('Napolitana', 'Agregados', 'Huevo duro', 600.00, 4),
    ('Napolitana', 'Sin ingredientes', 'Sin queso', 0.00, 0),
    ('Napolitana', 'Sin ingredientes', 'Sin tomate', 0.00, 1),
    ('Fugazzeta', 'Agregados', 'Extra muzzarella', 1400.00, 0),
    ('Fugazzeta', 'Agregados', 'Jamón', 1000.00, 1),
    ('Fugazzeta', 'Agregados', 'Morrón asado', 800.00, 2),
    ('Fugazzeta', 'Agregados', 'Aceitunas', 700.00, 3),
    ('Fugazzeta', 'Agregados', 'Huevo duro', 600.00, 4),
    ('Fugazzeta', 'Sin ingredientes', 'Sin queso', 0.00, 0),
    ('Fugazzeta', 'Sin ingredientes', 'Sin cebolla', 0.00, 1)
  ) as o(product_name, group_name, name, price_delta, sort_order)
  join public.products pr
    on pr.business_id = v_business_id and pr.name = o.product_name
  join public.option_groups g
    on g.business_id = v_business_id
   and g.product_id = pr.id
   and g.name = o.group_name
  on conflict (business_id, option_group_id, name) do update
  set price_delta = excluded.price_delta,
      is_default = excluded.is_default,
      sort_order = excluded.sort_order,
      is_active = excluded.is_active;

  -- ── Promociones ────────────────────────────────────────
  -- Se insertan/actualizan inactivas, se upsertean sus items y se activan al
  -- final para no chocar con el trigger diferido promotions_require_items.
  insert into public.promotions (
    business_id, name, description, days, price, is_active, is_available
  )
  values (
    v_business_id,
    'combo 2 pizzas grandes + gaseosa 1,5 L',
    'Dos pizzas grandes: muzzarella y napolitana, y una gaseosa de 1,5 L.',
    '{}'::integer[],
    39900.00,
    false,
    false
  )
  on conflict (business_id, name) do update
  set description = excluded.description,
      days = excluded.days,
      price = excluded.price,
      is_active = excluded.is_active,
      is_available = excluded.is_available
  returning id into v_promo_combo;

  insert into public.promotions (
    business_id, name, description, days, price, is_active, is_available
  )
  values (
    v_business_id,
    'docena de empanadas surtidas',
    'Doce empanadas caseras surtidas: carne, pollo y jamón y queso.',
    '{}'::integer[],
    16500.00,
    false,
    false
  )
  on conflict (business_id, name) do update
  set description = excluded.description,
      days = excluded.days,
      price = excluded.price,
      is_active = excluded.is_active,
      is_available = excluded.is_available
  returning id into v_promo_empanadas;

  insert into public.promotions (
    business_id, name, description, days, price, is_active, is_available
  )
  values (
    v_business_id,
    'combo familiar (pizza + 6 empanadas + gaseosa)',
    'Una pizza grande, seis empanadas surtidas y una gaseosa de 1,5 L.',
    '{}'::integer[],
    29900.00,
    false,
    false
  )
  on conflict (business_id, name) do update
  set description = excluded.description,
      days = excluded.days,
      price = excluded.price,
      is_active = excluded.is_active,
      is_available = excluded.is_available
  returning id into v_promo_familiar;

  insert into public.promotions (
    business_id, name, description, days, price, is_active, is_available
  )
  values (
    v_business_id,
    'pizza grande + cerveza artesanal',
    null,
    '{}'::integer[],
    21900.00,
    false,
    false
  )
  on conflict (business_id, name) do update
  set description = excluded.description,
      days = excluded.days,
      price = excluded.price,
      is_active = excluded.is_active,
      is_available = excluded.is_available
  returning id into v_promo_cerveza;

  -- Combo: Muzzarella grande + Napolitana grande + Pepsi 1,5 L.
  insert into public.promotion_items (
    promotion_id, presentation_id, quantity, business_id
  )
  select
    v_promo_combo, pn.id, x.quantity, v_business_id
  from (values
    ('Muzzarella', 'Grande', 1),
    ('Napolitana', 'Grande', 1),
    ('Pepsi', '1,5 L', 1)
  ) as x(product_name, presentation_name, quantity)
  join public.products pr
    on pr.business_id = v_business_id and pr.name = x.product_name
  join public.presentations pn
    on pn.business_id = v_business_id
   and pn.product_id = pr.id
   and pn.name = x.presentation_name
  on conflict (promotion_id, presentation_id) do update
  set quantity = excluded.quantity;

  -- Docena surtida: 4 carne + 4 pollo + 4 jamón y queso (unidad).
  insert into public.promotion_items (
    promotion_id, presentation_id, quantity, business_id
  )
  select
    v_promo_empanadas, pn.id, x.quantity, v_business_id
  from (values
    ('Carne cortada a cuchillo', 'Unidad', 4),
    ('Pollo', 'Unidad', 4),
    ('Jamón y queso', 'Unidad', 4)
  ) as x(product_name, presentation_name, quantity)
  join public.products pr
    on pr.business_id = v_business_id and pr.name = x.product_name
  join public.presentations pn
    on pn.business_id = v_business_id
   and pn.product_id = pr.id
   and pn.name = x.presentation_name
  on conflict (promotion_id, presentation_id) do update
  set quantity = excluded.quantity;

  -- Familiar: Muzzarella grande + 3 carne + 3 pollo (unidad) + Pepsi 1,5 L.
  insert into public.promotion_items (
    promotion_id, presentation_id, quantity, business_id
  )
  select
    v_promo_familiar, pn.id, x.quantity, v_business_id
  from (values
    ('Muzzarella', 'Grande', 1),
    ('Carne cortada a cuchillo', 'Unidad', 3),
    ('Pollo', 'Unidad', 3),
    ('Pepsi', '1,5 L', 1)
  ) as x(product_name, presentation_name, quantity)
  join public.products pr
    on pr.business_id = v_business_id and pr.name = x.product_name
  join public.presentations pn
    on pn.business_id = v_business_id
   and pn.product_id = pr.id
   and pn.name = x.presentation_name
  on conflict (promotion_id, presentation_id) do update
  set quantity = excluded.quantity;

  -- Cerveza: Muzzarella grande + cerveza artesanal botella.
  insert into public.promotion_items (
    promotion_id, presentation_id, quantity, business_id
  )
  select
    v_promo_cerveza, pn.id, x.quantity, v_business_id
  from (values
    ('Muzzarella', 'Grande', 1),
    ('Cerveza artesanal', 'Botella', 1)
  ) as x(product_name, presentation_name, quantity)
  join public.products pr
    on pr.business_id = v_business_id and pr.name = x.product_name
  join public.presentations pn
    on pn.business_id = v_business_id
   and pn.product_id = pr.id
   and pn.name = x.presentation_name
  on conflict (promotion_id, presentation_id) do update
  set quantity = excluded.quantity;

  update public.promotions
  set is_active = true,
      is_available = true
  where business_id = v_business_id
    and id in (v_promo_combo, v_promo_empanadas, v_promo_familiar, v_promo_cerveza);

  -- ── Horarios ───────────────────────────────────────────
  -- Martes a domingo, dos turnos; lunes cerrado. Upsert por (business_id, day_of_week, opens_at).
  insert into public.business_hours (
    business_id, day_of_week, opens_at, closes_at
  )
  select
    v_business_id, d.day_of_week, t.opens_at, t.closes_at
  from (values (0), (2), (3), (4), (5), (6)) as d(day_of_week)
  cross join (values
    (time '11:30', time '15:00'),
    (time '19:00', time '23:30')
  ) as t(opens_at, closes_at)
  on conflict (business_id, day_of_week, opens_at) do update
  set closes_at = excluded.closes_at;

  -- ── Orden final del catálogo ───────────────────────────
  -- Los triggers de insert pisan sort_order; se fija al final.
  update public.categories c
  set sort_order = v.ord
  from (values
    ('Entradas', 0),
    ('Pizzas', 1),
    ('Empanadas', 2),
    ('Platos', 3),
    ('Bebidas', 4),
    ('Postres', 5)
  ) as v(name, ord)
  where c.business_id = v_business_id and c.name = v.name;

  update public.products p
  set sort_order = v.ord
  from (values
    ('Provoleta', 0),
    ('Bastones de muzzarella', 1),
    ('Papas rústicas con cheddar y panceta', 2),
    ('Rabas', 3),
    ('Tortilla de papas', 4),
    ('Muzzarella', 0),
    ('Napolitana', 1),
    ('Fugazzeta', 2),
    ('Cuatro quesos', 3),
    ('Vegetariana', 4),
    ('Diavola', 5),
    ('Sin TACC', 6),
    ('Calabresa', 7),
    ('Carne cortada a cuchillo', 0),
    ('Pollo', 1),
    ('Jamón y queso', 2),
    ('Humita', 3),
    ('Verdura', 4),
    ('Roquefort', 5),
    ('Milanesa napolitana con papas', 0),
    ('Hamburguesa completa', 1),
    ('Pollo al limón con papas', 2),
    ('Pepsi', 0),
    ('Sprite', 1),
    ('Fanta', 2),
    ('Agua', 3),
    ('Cerveza artesanal', 4),
    ('Limonada casera', 5),
    ('Vino de la casa', 6),
    ('Tiramisú', 0),
    ('Flan casero', 1),
    ('Helado de almendras', 2),
    ('Queso y dulce', 3)
  ) as v(name, ord)
  where p.business_id = v_business_id and p.name = v.name;

  update public.option_groups g
  set sort_order = v.ord
  from (values
    ('Muzzarella', 'Agregados', 0),
    ('Muzzarella', 'Sin ingredientes', 1),
    ('Napolitana', 'Agregados', 0),
    ('Napolitana', 'Sin ingredientes', 1),
    ('Fugazzeta', 'Agregados', 0),
    ('Fugazzeta', 'Sin ingredientes', 1)
  ) as v(product_name, group_name, ord)
  join public.products p
    on p.business_id = v_business_id and p.name = v.product_name
  where g.business_id = v_business_id
    and g.product_id = p.id
    and g.name = v.group_name;

  update public.options o
  set sort_order = v.ord
  from (values
    ('Muzzarella', 'Agregados', 'Extra muzzarella', 0),
    ('Muzzarella', 'Agregados', 'Jamón', 1),
    ('Muzzarella', 'Agregados', 'Morrón asado', 2),
    ('Muzzarella', 'Agregados', 'Aceitunas', 3),
    ('Muzzarella', 'Agregados', 'Huevo duro', 4),
    ('Muzzarella', 'Sin ingredientes', 'Sin queso', 0),
    ('Muzzarella', 'Sin ingredientes', 'Sin orégano', 1),
    ('Napolitana', 'Agregados', 'Extra muzzarella', 0),
    ('Napolitana', 'Agregados', 'Jamón', 1),
    ('Napolitana', 'Agregados', 'Morrón asado', 2),
    ('Napolitana', 'Agregados', 'Aceitunas', 3),
    ('Napolitana', 'Agregados', 'Huevo duro', 4),
    ('Napolitana', 'Sin ingredientes', 'Sin queso', 0),
    ('Napolitana', 'Sin ingredientes', 'Sin tomate', 1),
    ('Fugazzeta', 'Agregados', 'Extra muzzarella', 0),
    ('Fugazzeta', 'Agregados', 'Jamón', 1),
    ('Fugazzeta', 'Agregados', 'Morrón asado', 2),
    ('Fugazzeta', 'Agregados', 'Aceitunas', 3),
    ('Fugazzeta', 'Agregados', 'Huevo duro', 4),
    ('Fugazzeta', 'Sin ingredientes', 'Sin queso', 0),
    ('Fugazzeta', 'Sin ingredientes', 'Sin cebolla', 1)
  ) as v(product_name, group_name, option_name, ord)
  join public.products p
    on p.business_id = v_business_id and p.name = v.product_name
  join public.option_groups g
    on g.business_id = v_business_id
   and g.product_id = p.id
   and g.name = v.group_name
  where o.business_id = v_business_id
    and o.option_group_id = g.id
    and o.name = v.option_name;
end $$;
