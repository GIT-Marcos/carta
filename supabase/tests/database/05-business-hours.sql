begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(33);

-- ── Setup (como superusuario, sin RLS) ────────────────────────────────
insert into auth.users (id, instance_id, aud, role, email)
values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'hours-a@test.dev'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'hours-b@test.dev');

insert into public.businesses (id, name, slug) overriding system value
values (1, 'Negocio A', 'neg-a'),
       (2, 'Negocio B', 'neg-b');

insert into public.business_memberships (user_id, business_id)
values
  ('00000000-0000-0000-0000-0000000000a1', 1),
  ('00000000-0000-0000-0000-0000000000b1', 2);

insert into public.business_hours (business_id, day_of_week, opens_at, closes_at)
values
  (1, 1, '12:00', '15:00'),
  (1, 1, '19:00', '23:30'),
  (1, 6, '12:00', '00:00'),
  (2, 2, '09:00', '18:00');

-- ── Constraints y privilegios (7 asserts) ─────────────────────────────
select throws_ok(
  $$ insert into public.business_hours (business_id, day_of_week, opens_at, closes_at)
     values (1, 7, '10:00', '11:00') $$,
  '23514',
  'new row for relation "business_hours" violates check constraint "business_hours_day_check"',
  'el día fuera de 0–6 viola business_hours_day_check'
);

select throws_ok(
  $$ insert into public.business_hours (business_id, day_of_week, opens_at, closes_at)
     values (1, 2, '10:00', '10:00') $$,
  '23514',
  'new row for relation "business_hours" violates check constraint "business_hours_time_check"',
  'inicio igual a fin viola business_hours_time_check'
);

select throws_ok(
  $$ insert into public.business_hours (business_id, day_of_week, opens_at, closes_at)
     values (1, 1, '12:00', '14:00') $$,
  '23505',
  'duplicate key value violates unique constraint "business_hours_pkey"',
  'la PK impide dos turnos con el mismo día y hora de inicio'
);

select is(
  has_table_privilege('anon', 'public.business_hours', 'INSERT'),
  false,
  'anon no conserva INSERT sobre business_hours'
);

select is(
  has_table_privilege('anon', 'public.business_hours', 'UPDATE'),
  false,
  'anon no conserva UPDATE sobre business_hours'
);

select is(
  has_table_privilege('anon', 'public.business_hours', 'DELETE'),
  false,
  'anon no conserva DELETE sobre business_hours'
);

select is(
  (select not prosecdef
   from pg_proc
   where oid = 'public.save_business_hours(bigint,jsonb)'::regprocedure)
    and has_function_privilege(
      'authenticated',
      'public.save_business_hours(bigint,jsonb)',
      'EXECUTE'
    )
    and not has_function_privilege(
      'anon',
      'public.save_business_hours(bigint,jsonb)',
      'EXECUTE'
    ),
  true,
  'save_business_hours es security invoker y solo authenticated lo ejecuta'
);

-- ── Como anon (2 asserts) ─────────────────────────────────────────────
set local role anon;

select is(
  (select count(*)::int from public.business_hours),
  4,
  'anon ve los horarios de todos los negocios'
);

select throws_ok(
  $$ insert into public.business_hours (business_id, day_of_week, opens_at, closes_at)
     values (1, 0, '09:00', '10:00') $$,
  '42501',
  'permission denied for table business_hours',
  'anon no puede insertar horarios'
);

-- ── Como miembro de A (4 asserts) ─────────────────────────────────────
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select is(
  (select count(*)::int from public.business_hours where business_id = 1),
  3,
  'A ve los 3 horarios de su negocio'
);

select is(
  (select count(*)::int from public.business_hours where business_id = 2),
  0,
  'A no ve los horarios del negocio B'
);

select lives_ok(
  $$ insert into public.business_hours (business_id, day_of_week, opens_at, closes_at)
     values (1, 0, '10:00', '11:00') $$,
  'A puede insertar un horario propio'
);

select throws_ok(
  $$ insert into public.business_hours (business_id, day_of_week, opens_at, closes_at)
     values (2, 3, '10:00', '11:00') $$,
  '42501',
  'new row violates row-level security policy for table "business_hours"',
  'A no puede insertar horarios en el negocio B'
);

-- ── RPC save_business_hours (18 asserts) ──────────────────────────────
select lives_ok(
  $$ select public.save_business_hours(
       1,
       '[{"day_of_week":1,"opens_at":"12:00","closes_at":"15:00"},
         {"day_of_week":1,"opens_at":"19:00","closes_at":"23:30"},
         {"day_of_week":5,"opens_at":"20:00","closes_at":"02:00"}]'::jsonb
     ) $$,
  'el RPC guarda múltiples turnos y un turno nocturno'
);

select is(
  (select string_agg(
            format('%s:%s-%s', day_of_week, opens_at, closes_at),
            ',' order by day_of_week, opens_at
          )
   from public.business_hours
   where business_id = 1),
  '1:12:00:00-15:00:00,1:19:00:00-23:30:00,5:20:00:00-02:00:00',
  'el RPC reemplaza la semana completa'
);

select throws_ok(
  $$ select public.save_business_hours(
       1, '[{"day_of_week":7,"opens_at":"10:00","closes_at":"11:00"}]'::jsonb
     ) $$,
  'P0001',
  'Día inválido: usá valores de 0 (domingo) a 6 (sábado).',
  'el RPC rechaza un día fuera de rango'
);

select is(
  (select count(*)::int from public.business_hours where business_id = 1),
  3,
  'el rechazo por día inválido no modifica los horarios'
);

select throws_ok(
  $$ select public.save_business_hours(
       1,
       '[{"day_of_week":1,"opens_at":"12:00","closes_at":"15:00"},
         {"day_of_week":1,"opens_at":"14:00","closes_at":"18:00"}]'::jsonb
     ) $$,
  'P0001',
  'Hay horarios superpuestos: revisá los turnos que cruzan medianoche.',
  'el RPC rechaza un solapamiento en el mismo día'
);

select is(
  (select count(*)::int from public.business_hours where business_id = 1),
  3,
  'el rechazo por solapamiento del mismo día no modifica los horarios'
);

select throws_ok(
  $$ select public.save_business_hours(
       1,
       '[{"day_of_week":5,"opens_at":"20:00","closes_at":"02:00"},
         {"day_of_week":6,"opens_at":"01:00","closes_at":"03:00"}]'::jsonb
     ) $$,
  'P0001',
  'Hay horarios superpuestos: revisá los turnos que cruzan medianoche.',
  'el RPC rechaza un solapamiento entre días'
);

select is(
  (select count(*)::int from public.business_hours where business_id = 1),
  3,
  'el rechazo por solapamiento entre días no modifica los horarios'
);

select throws_ok(
  $$ select public.save_business_hours(
       1,
       '[{"day_of_week":6,"opens_at":"20:00","closes_at":"02:00"},
         {"day_of_week":0,"opens_at":"00:00","closes_at":"02:00"}]'::jsonb
     ) $$,
  'P0001',
  'Hay horarios superpuestos: revisá los turnos que cruzan medianoche.',
  'el RPC rechaza un solapamiento en el cruce sábado→domingo'
);

select is(
  (select count(*)::int from public.business_hours where business_id = 1),
  3,
  'el rechazo por solapamiento sábado→domingo no modifica los horarios'
);

select throws_ok(
  $$
  do $do$
  begin
    begin
      perform public.save_business_hours(
        1, '[{"day_of_week":2,"opens_at":"10:00","closes_at":"10:00"}]'::jsonb
      );
    exception when others then
      if (select count(*) from public.business_hours where business_id = 1) <> 3 then
        raise exception 'Un error de validación modificó los horarios guardados.';
      end if;
      raise;
    end;
  end;
  $do$;
  $$,
  'P0001',
  'El inicio y el fin de un turno no pueden ser iguales.',
  'el RPC rechaza inicio igual a fin y no deja cambios'
);

select lives_ok(
  $$
  do $do$
  begin
    perform public.save_business_hours(
      1,
      '[{"day_of_week":2,"opens_at":"10:00","closes_at":"12:00"},
        {"day_of_week":2,"opens_at":"12:00","closes_at":"14:00"}]'::jsonb
    );
    if (select count(*) from public.business_hours where business_id = 1) <> 2 then
      raise exception 'Los turnos contiguos no quedaron como 2 filas.';
    end if;
  end;
  $do$;
  $$,
  'el RPC acepta turnos contiguos y guarda 2 filas'
);

select lives_ok(
  $$
  do $do$
  begin
    perform public.save_business_hours(1, '[]'::jsonb);
    if exists (select 1 from public.business_hours where business_id = 1) then
      raise exception 'El payload vacío no borró todos los horarios.';
    end if;
  end;
  $do$;
  $$,
  'el RPC borra todos los horarios con []'
);

select lives_ok(
  $$
  do $do$
  begin
    perform public.save_business_hours(
      1,
      '[{"day_of_week":2,"opens_at":"10:00:00","closes_at":"12:00:00"}]'::jsonb
    );
    if (select count(*) from public.business_hours where business_id = 1) <> 1 then
      raise exception 'El RPC no guardó el horario con segundos.';
    end if;
  end;
  $do$;
  $$,
  'el RPC acepta horas HH:MM:SS'
);

select lives_ok(
  $$
  do $do$
  begin
    perform public.save_business_hours(1, null::jsonb);
    if exists (select 1 from public.business_hours where business_id = 1) then
      raise exception 'null no borró todos los horarios.';
    end if;
  end;
  $do$;
  $$,
  'el RPC borra todos los horarios con null'
);

select lives_ok(
  $$
  do $do$
  begin
    perform public.save_business_hours(
      1,
      '[{"day_of_week":2,"opens_at":"10:00","closes_at":"12:00"}]'::jsonb
    );
    perform public.save_business_hours(1, 'null'::jsonb);
    if exists (select 1 from public.business_hours where business_id = 1) then
      raise exception 'El payload JSON null no borró todos los horarios.';
    end if;
  end;
  $do$;
  $$,
  'el RPC borra todos los horarios con JSON null'
);

select throws_ok(
  $$ select public.save_business_hours(1, '{}'::jsonb) $$,
  'P0001',
  'Los horarios deben ser una lista.',
  'el RPC rechaza un payload que no es un array'
);

select throws_ok(
  $$
  select public.save_business_hours(
    1,
    '[{"day_of_week":1.5,"opens_at":"10:00","closes_at":"12:00"}]'::jsonb
  )
  $$,
  'P0001',
  'Día inválido: usá valores de 0 (domingo) a 6 (sábado).',
  'el RPC rechaza un day_of_week no entero'
);

-- ── Permiso y borrado (2 asserts) ─────────────────────────────────────
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select throws_ok(
  $$ select public.save_business_hours(1, '[]'::jsonb) $$,
  'P0001',
  'No tenés permiso para editar los horarios de este negocio.',
  'B no puede editar los horarios del negocio A'
);

reset role;

select lives_ok(
  $$
  do $do$
  begin
    perform public.delete_business(2);
    if exists (select 1 from public.business_hours where business_id = 2) then
      raise exception 'delete_business dejó horarios huérfanos.';
    end if;
  end;
  $do$;
  $$,
  'delete_business borra también los horarios del negocio'
);

select * from finish();
rollback;
