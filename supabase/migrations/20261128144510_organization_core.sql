create schema if not exists saints_private;
revoke all on schema saints_private from public, anon, authenticated;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  workspace_owner_id uuid not null unique references public.personal_workspaces(owner_id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 100),
  created_at timestamptz not null default now()
);
create table public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index organization_members_user_idx on public.organization_members(user_id, organization_id);
create unique index organization_members_one_owner_idx
  on public.organization_members(organization_id) where role = 'owner';

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
revoke all on public.organizations, public.organization_members from public, anon, authenticated;
grant select (id, name, created_at) on public.organizations to authenticated;
grant select (organization_id, user_id, role) on public.organization_members to authenticated;

create policy "Read own membership" on public.organization_members
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Read member organizations" on public.organizations
  for select to authenticated using (exists (
    select 1 from public.organization_members m
    where m.organization_id = organizations.id and m.user_id = (select auth.uid())
  ));

-- Provision the organization and initial owner atomically with onboarding.
create function saints_private.sync_workspace_organization() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  target_organization uuid;
begin
  insert into public.organizations(workspace_owner_id, name)
  values (new.owner_id, new.name)
  on conflict (workspace_owner_id) do update set name = excluded.name
  returning id into target_organization;

  insert into public.organization_members(organization_id, user_id, role)
  values (target_organization, new.owner_id, 'owner')
  on conflict (organization_id, user_id) do nothing;
  return new;
end;
$$;
revoke all on function saints_private.sync_workspace_organization() from public, anon, authenticated;
create trigger workspace_organization_sync after insert or update of name
  on public.personal_workspaces for each row execute function saints_private.sync_workspace_organization();

insert into public.organizations(workspace_owner_id, name)
select owner_id, name from public.personal_workspaces on conflict (workspace_owner_id) do nothing;
insert into public.organization_members(organization_id, user_id, role)
select id, workspace_owner_id, 'owner' from public.organizations
on conflict (organization_id, user_id) do nothing;
