create table public.crm_configurations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  configuration jsonb not null check (
    jsonb_typeof(configuration) = 'object'
    and octet_length(configuration::text) <= 8192
    and configuration ?& array['name','segment','goal','fields','stages','entities','views','tasks','metrics']
    and configuration - array['name','segment','goal','fields','stages','entities','views','tasks','metrics'] = '{}'::jsonb
    and configuration->>'name' = name
    and jsonb_typeof(configuration->'segment') = 'string'
    and char_length(configuration->>'segment') between 1 and 40
    and jsonb_typeof(configuration->'goal') = 'string'
    and char_length(configuration->>'goal') <= 140
    and jsonb_typeof(configuration->'fields') = 'array'
    and jsonb_typeof(configuration->'stages') = 'array'
    and jsonb_typeof(configuration->'entities') = 'array'
    and jsonb_typeof(configuration->'views') = 'array'
    and jsonb_typeof(configuration->'tasks') = 'array'
    and jsonb_typeof(configuration->'metrics') = 'array'
    and not jsonb_path_exists(configuration, 'strict $.* ? (@.type() == "array" && @.size() > 8)')
    and not jsonb_path_exists(configuration, 'strict $.* ? (@.type() == "array")[*] ? (@.type() != "string")')
    and not jsonb_path_exists(configuration, 'strict $.fields ? (@.size() == 0)')
    and not jsonb_path_exists(configuration, 'strict $.stages ? (@.size() == 0)')
  ),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index crm_configurations_name_idx on public.crm_configurations(organization_id, lower(name));
create index crm_configurations_recent_idx on public.crm_configurations(organization_id, created_at desc, id);
alter table public.crm_configurations enable row level security;
revoke all on public.crm_configurations from public, anon, authenticated;
grant select, delete on public.crm_configurations to authenticated;
grant insert (organization_id, name, configuration) on public.crm_configurations to authenticated;
grant update (name, configuration) on public.crm_configurations to authenticated;

create policy "Read organization CRM" on public.crm_configurations for select to authenticated using (exists (
  select 1 from public.organization_members m
  where m.organization_id = crm_configurations.organization_id and m.user_id = (select auth.uid())
));
create policy "Create organization CRM" on public.crm_configurations for insert to authenticated with check (exists (
  select 1 from public.organization_members m where m.organization_id = crm_configurations.organization_id
  and m.user_id = (select auth.uid()) and m.role in ('owner', 'admin', 'member')
));
create policy "Update organization CRM" on public.crm_configurations for update to authenticated using (exists (
  select 1 from public.organization_members m where m.organization_id = crm_configurations.organization_id
  and m.user_id = (select auth.uid()) and m.role in ('owner', 'admin', 'member')
)) with check (exists (
  select 1 from public.organization_members m where m.organization_id = crm_configurations.organization_id
  and m.user_id = (select auth.uid()) and m.role in ('owner', 'admin', 'member')
));
create policy "Delete organization CRM" on public.crm_configurations for delete to authenticated using (exists (
  select 1 from public.organization_members m where m.organization_id = crm_configurations.organization_id
  and m.user_id = (select auth.uid()) and m.role in ('owner', 'admin')
));

create function saints_private.bump_crm_revision() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;
revoke all on function saints_private.bump_crm_revision() from public, anon, authenticated;
create trigger crm_revision before update on public.crm_configurations
  for each row execute function saints_private.bump_crm_revision();
