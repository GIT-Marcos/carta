begin;
-- El Storage API setea este GUC antes de borrar; sin él, el trigger
-- protect_objects_delete bloquea los DELETE directos en storage.objects.
set local storage.allow_delete_query = 'true';
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(11);

-- ── Setup (como superusuario: sin RLS; el trigger aplica igual) ───────
-- Si el esquema local de storage.objects exigiera columnas NOT NULL extra al
-- insertar con (bucket_id, name), completar ese valor SOLO en este setup
-- (la migración no cambia).
select lives_ok(
  $$ insert into public.businesses (id, name, slug) overriding system value
     values (60, 'Negocio Imagenes', 'neg-imagenes') $$,
  'crear el negocio 60 no falla'
);

-- ── Cuota exacta y violación (criterio 7 del brief) ───────────────────
select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     select 'product-images', '60/img-'||g||'.jpg' from generate_series(1,500) g $$,
  '500 objetos en la carpeta del negocio 60 pasan (cuota exacta)'
);

select is(
  (select count(*) from storage.objects
    where bucket_id = 'product-images'
      and (storage.foldername(name))[1] = '60')::text,
  '500',
  'la carpeta 60 tiene exactamente 500 objetos'
);

select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '60/img-501.jpg') $$,
  '23514',
  'Límite de 500 imágenes alcanzado para el negocio 60.',
  'el objeto 501 en la carpeta del negocio supera la cuota'
);

select lives_ok(
  $$ delete from storage.objects where name = '60/img-1.jpg' $$,
  'borrar uno libera un lugar'
);

select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '60/img-502.jpg') $$,
  'borrar uno permite subir otro'
);

select is(
  (select count(*) from storage.objects
    where bucket_id = 'product-images'
      and (storage.foldername(name))[1] = '60')::text,
  '500',
  'la cuota de la carpeta 60 se mantiene en 500'
);

-- ── Objetos ajenos no cuentan ─────────────────────────────────────────
select lives_ok(
  $$ insert into storage.buckets (id, name, public)
     values ('other-bucket', 'other-bucket', false) $$,
  'crear otro bucket no falla'
);

select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('other-bucket', '60/img-999.jpg') $$,
  'otro bucket no dispara la cuota (cláusula when)'
);

select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('product-images', '70/img-1.jpg') $$,
  'otra carpeta no cuenta para la cuota del negocio 60'
);

select is(
  (select count(*) from storage.objects
    where bucket_id = 'product-images'
      and (storage.foldername(name))[1] = '60')::text,
  '500',
  'los objetos ajenos no suman a la carpeta del negocio 60'
);

select * from finish();
rollback;
