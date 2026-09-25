-- Cliente ficticio persistente (plan genérico) — SOLO dev/qa
insert into public.businesses (name, slug)
values ('Cliente Demo (Plan Genérico)', 'cliente-demo')
on conflict (slug) do nothing;

insert into public.business_memberships (user_id, business_id)
values ('0a8986d2-d63b-4563-9e26-269882c455c1', 1)
on conflict do nothing;
