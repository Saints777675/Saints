create table public.organization_service_catalog (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (btrim(name) <> '' and char_length(name) <= 90),
  duration_value numeric not null check (scale(duration_value) <= 2 and duration_value > 0),
  duration_unit text not null check (duration_unit in ('hours', 'days')),
  base_price_cents integer not null check (base_price_cents between 0 and 999999999),
  active boolean not null default true,
  revision integer not null default 1 check (revision > 0),
  unique (organization_id, id),
  check (duration_value <= case duration_unit when 'hours' then 8760 else 365 end)
);
create unique index organization_service_catalog_name
  on public.organization_service_catalog (organization_id, lower(btrim(name)));
create index organization_service_catalog_list
  on public.organization_service_catalog (organization_id, active, name, id);

create table public.organization_schedulable_resources (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (btrim(name) <> '' and char_length(name) <= 90),
  description text not null default '' check (char_length(description) <= 400),
  display_order integer not null default 0 check (display_order between 0 and 9999),
  active boolean not null default true,
  revision integer not null default 1 check (revision > 0),
  unique (organization_id, id)
);
create unique index organization_schedulable_resources_name
  on public.organization_schedulable_resources (organization_id, lower(btrim(name)));
create index organization_schedulable_resources_list
  on public.organization_schedulable_resources (organization_id, active, display_order, name, id);

alter table public.organization_service_catalog enable row level security;
alter table public.organization_schedulable_resources enable row level security;
revoke all on public.organization_service_catalog, public.organization_schedulable_resources
  from public, anon, authenticated;
grant select on public.organization_service_catalog, public.organization_schedulable_resources to authenticated;
grant insert (organization_id, name, duration_value, duration_unit, base_price_cents, active),
  update (name, duration_value, duration_unit, base_price_cents, active, revision)
  on public.organization_service_catalog to authenticated;
grant insert (organization_id, name, description, display_order, active),
  update (name, description, display_order, active, revision)
  on public.organization_schedulable_resources to authenticated;

-- Disabled items remain available to owners while operational lists expose active items.
do $$
declare catalog text;
begin
  foreach catalog in array array['organization_service_catalog','organization_schedulable_resources'] loop
    execute format('create policy catalog_read on public.%1$I for select to authenticated using (exists (
      select 1 from public.organization_members m join public.organizations o on o.id = m.organization_id
      where m.organization_id = %1$I.organization_id and m.user_id = (select auth.uid())
        and o.segment = ''estetica_automotiva'' and (m.role = ''owner'' or %1$I.active)
    ))', catalog);
    execute format('create policy catalog_owner_insert on public.%1$I for insert to authenticated with check (exists (
      select 1 from public.organization_members m join public.organizations o on o.id = m.organization_id
      where m.organization_id = %1$I.organization_id and m.user_id = (select auth.uid())
        and o.segment = ''estetica_automotiva'' and m.role = ''owner''
    ))', catalog);
    execute format('create policy catalog_owner_update on public.%1$I for update to authenticated using (exists (
      select 1 from public.organization_members m join public.organizations o on o.id = m.organization_id
      where m.organization_id = %1$I.organization_id and m.user_id = (select auth.uid())
        and o.segment = ''estetica_automotiva'' and m.role = ''owner''
    ))', catalog);
  end loop;
end;
$$;
