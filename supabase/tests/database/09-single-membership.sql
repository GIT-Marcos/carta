begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(2);

-- ── Setup (como superusuario, sin RLS) ────────────────────────────────
insert into auth.users (id, instance_id, aud, role, email)
values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'c@test.dev'),
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'd@test.dev');

insert into public.businesses (id, name, slug) overriding system value
values (1, 'Negocio A', 'neg-a'),
       (2, 'Negocio B', 'neg-b');

insert into public.business_memberships (user_id, business_id)
values ('00000000-0000-0000-0000-0000000000c1', 1);

select throws_ok(
  $$ insert into public.business_memberships (user_id, business_id)
     values ('00000000-0000-0000-0000-0000000000c1', 2) $$,
  '23505',
  null,
  'el mismo usuario no puede tener una segunda membresía'
);

select lives_ok(
  $$ insert into public.business_memberships (user_id, business_id)
     values ('00000000-0000-0000-0000-0000000000d1', 2) $$,
  'otro usuario puede unirse a otro negocio'
);

select * from finish();
rollback;
