begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(2);

-- 1) Toda tabla base de `public` tiene RLS habilitada.
select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and not c.relrowsecurity
  $$,
  'Todas las tablas de public tienen RLS habilitada'
);

-- 2) Toda tabla base de `public` tiene al menos una policy.
select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and not exists (
        select 1
        from pg_policies p
        where p.schemaname = 'public'
          and p.tablename = c.relname
      )
  $$,
  'Todas las tablas de public tienen al menos una policy'
);

select * from finish();
rollback;
