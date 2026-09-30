-- Datos base de desarrollo (plan genérico) — SOLO dev/qa, idempotente
-- Requiere: usuario demo existente en auth.users (creado por Dashboard)

-- paleta 'fuego' = ejemplo; definida como tokens en el código (README §13).
-- Si la paleta aún no existe en tokens.css, el shell cae a la paleta base (fallback seguro).
insert into public.businesses (name, slug, whatsapp, instagram, palette_id)
values ('Cliente Demo (Plan Genérico)', 'cliente-demo', '+5491122334455', 'clientedemo', 'fuego')
on conflict (slug) do nothing;

insert into public.business_memberships (user_id, business_id)
values ('fefc4a1a-d809-497a-bba4-c165223f7798',
        (select id from public.businesses where slug = 'cliente-demo'))
on conflict do nothing;

-- Categorías (prioridad 1-3)
insert into public.categories (business_id, name, description, priority)
values
  ((select id from public.businesses where slug = 'cliente-demo'), 'Pastas', 'Platos de pasta', 1),
  ((select id from public.businesses where slug = 'cliente-demo'), 'Hamburguesas', 'Hamburguesas y acompañamientos', 2),
  ((select id from public.businesses where slug = 'cliente-demo'), 'Bebidas', 'Bebidas sin alcohol', 3)
on conflict (business_id, name) do nothing;

-- Productos (Empanada sin categoría: demuestra category_id nullable)
insert into public.products (business_id, category_id, name, description)
values
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.categories where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Pastas'),
   'Canelones', 'Canelones de acelga y ricota con salsa'),
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.categories where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Pastas'),
   'Ñoquis', 'Ñoquis de papa caseros'),
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.categories where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Hamburguesas'),
   'Hamburguesa', 'Hamburguesa de carne'),
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.categories where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Hamburguesas'),
   'Papas', 'Papas fritas'),
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.categories where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Bebidas'),
   'Gaseosa', 'Gaseosa'),
  ((select id from public.businesses where slug = 'cliente-demo'),
   null,
   'Empanada', 'Empanada de carne')
on conflict (business_id, name) do nothing;

-- Variantes
insert into public.variants (business_id, product_id, name, size, unit, price)
values
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.products where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Canelones'),
   'Canelones de acelga', 'XL', 'unidad', 4800),
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.products where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Ñoquis'),
   'Ñoquis al pesto', null, 'kg', 3800),
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.products where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Hamburguesa'),
   'Mediana', null, 'unidad', 5200),
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.products where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Hamburguesa'),
   'Grande', null, 'unidad', 6200),
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.products where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Hamburguesa'),
   'XL', null, 'unidad', 7200),
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.products where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Papas'),
   'Papas fritas', null, 'unidad', 2100),
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.products where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Gaseosa'),
   'Pepsi Zero 2.5 lts', '2.5 lts', 'unidad', 2500),
  ((select id from public.businesses where slug = 'cliente-demo'),
   (select id from public.products where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Empanada'),
   'Empanada de carne', null, 'unidad', 950)
on conflict (business_id, product_id, name) do nothing;

-- Promociones
insert into public.promotions (business_id, name, description, days, price)
values
  ((select id from public.businesses where slug = 'cliente-demo'),
   'Combo Familiar', '2 hamburguesas grandes, papas y 2 gaseosas', '{}', 14500),
  ((select id from public.businesses where slug = 'cliente-demo'),
   'Promo del lunes', '3 empanadas', array[1], 2500)
on conflict (business_id, name) do nothing;

-- Items de promoción
insert into public.promotion_items (promotion_id, variant_id, quantity, business_id)
values
  ((select id from public.promotions where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Combo Familiar'),
   (select id from public.variants where business_id = (select id from public.businesses where slug = 'cliente-demo')
     and product_id = (select id from public.products where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Hamburguesa')
     and name = 'Grande'),
   2,
   (select id from public.businesses where slug = 'cliente-demo')),
  ((select id from public.promotions where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Combo Familiar'),
   (select id from public.variants where business_id = (select id from public.businesses where slug = 'cliente-demo')
     and product_id = (select id from public.products where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Papas')
     and name = 'Papas fritas'),
   1,
   (select id from public.businesses where slug = 'cliente-demo')),
  ((select id from public.promotions where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Combo Familiar'),
   (select id from public.variants where business_id = (select id from public.businesses where slug = 'cliente-demo')
     and product_id = (select id from public.products where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Gaseosa')
     and name = 'Pepsi Zero 2.5 lts'),
   2,
   (select id from public.businesses where slug = 'cliente-demo')),
  ((select id from public.promotions where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Promo del lunes'),
   (select id from public.variants where business_id = (select id from public.businesses where slug = 'cliente-demo')
     and product_id = (select id from public.products where business_id = (select id from public.businesses where slug = 'cliente-demo') and name = 'Empanada')
     and name = 'Empanada de carne'),
   3,
   (select id from public.businesses where slug = 'cliente-demo'))
on conflict (promotion_id, variant_id) do nothing;
