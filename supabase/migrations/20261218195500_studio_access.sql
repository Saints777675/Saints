alter table public.organizations add column segment text
  check (segment is null or segment = 'estetica_automotiva');
grant select (segment) on public.organizations to authenticated;

create table saints_private.saints_operators (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table saints_private.organization_team_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (length(email) between 3 and 254),
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  created_by uuid not null,
  expires_at timestamptz not null,
  closed_at timestamptz
);
create unique index organization_open_invite on saints_private.organization_team_invites (organization_id, email)
  where closed_at is null;
create table saints_private.organization_access_events (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid not null,
  member_id uuid,
  action text not null check (action in ('activated', 'support_access', 'invited', 'accepted', 'deactivated')),
  reason text check (length(reason) between 5 and 300),
  created_at timestamptz not null default clock_timestamp(),
  check ((action = 'support_access') = (reason is not null))
);
alter table saints_private.saints_operators enable row level security;
alter table saints_private.organization_team_invites enable row level security;
alter table saints_private.organization_access_events enable row level security;
revoke all on saints_private.saints_operators, saints_private.organization_team_invites,
  saints_private.organization_access_events from public, anon, authenticated;

-- Membership checks use the same keys and roles as existing CRM policies.
create function saints_private.require_studio_owner(p_org uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if not exists (
    select 1 from public.organizations o join public.organization_members m on m.organization_id = o.id
    where o.id = p_org and o.segment = 'estetica_automotiva' and m.user_id = actor and m.role = 'owner'
  ) then raise exception 'Studio owner required' using errcode = '42501'; end if;
  return actor;
end;
$$;
revoke all on function saints_private.require_studio_owner(uuid) from public, anon, authenticated;

create function public.is_saints_operator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from saints_private.saints_operators where user_id = (select auth.uid()));
$$;

create function public.manage_studio_access(p_org uuid, p_action text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  studio public.organizations%rowtype;
  actor uuid := auth.uid();
  reason text := nullif(btrim(p_reason), '');
begin
  perform 1 from saints_private.saints_operators where user_id = actor for share;
  if not found then raise exception 'Saints operator required' using errcode = '42501'; end if;
  select * into studio from public.organizations where id = p_org for update;
  if not found then raise exception 'Studio unavailable' using errcode = 'P0002'; end if;

  if p_action = 'activate' then
    if studio.segment is null then
      if not exists (select 1 from public.organization_members where organization_id = p_org and role = 'owner')
        or exists (select 1 from public.organization_members where organization_id = p_org and role not in ('owner', 'member'))
      then raise exception 'Review existing roles before activation' using errcode = '23514'; end if;
      update public.organizations set segment = 'estetica_automotiva' where id = p_org returning * into studio;
      insert into saints_private.organization_access_events (organization_id, actor_id, action)
        values (p_org, actor, 'activated');
    end if;
  elsif p_action = 'support' then
    if studio.segment is distinct from 'estetica_automotiva' then
      raise exception 'Studio unavailable' using errcode = 'P0002';
    end if;
    if reason is null or length(reason) not between 5 and 300 then
      raise exception 'Support reason required' using errcode = '22023';
    end if;
    insert into saints_private.organization_access_events (organization_id, actor_id, action, reason)
      values (p_org, actor, 'support_access', reason);
  else raise exception 'Unknown action' using errcode = '22023';
  end if;
  return jsonb_build_object('id', studio.id, 'name', studio.name, 'segment', studio.segment);
end;
$$;

create function public.read_studio_team(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform saints_private.require_studio_owner(p_org);
  return jsonb_build_object(
    'members', coalesce((select jsonb_agg(to_jsonb(member_row)) from (
      select m.user_id as id, u.email, m.role
      from public.organization_members m join auth.users u on u.id = m.user_id
      where m.organization_id = p_org order by m.role desc, m.created_at, m.user_id limit 100
    ) member_row), '[]'::jsonb),
    'invitations', coalesce((select jsonb_agg(to_jsonb(invite_row)) from (
      select id, email, expires_at from saints_private.organization_team_invites
      where organization_id = p_org and closed_at is null and expires_at > now()
      order by expires_at, id limit 100
    ) invite_row), '[]'::jsonb)
  );
end;
$$;

create function public.invite_studio_member(p_org uuid, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  email_address text := lower(btrim(p_email));
  invite_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform 1 from public.organizations where id = p_org for update;
  actor := saints_private.require_studio_owner(p_org);
  if email_address is null or length(email_address) > 254 or email_address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Invalid email' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.organization_members m join auth.users u on u.id = m.user_id
    where m.organization_id = p_org and lower(u.email) = email_address
  ) then raise exception 'Already a member' using errcode = '23505'; end if;
  update saints_private.organization_team_invites set closed_at = now()
    where organization_id = p_org and email = email_address and closed_at is null;
  if (select count(*) from saints_private.organization_team_invites
      where organization_id = p_org and closed_at is null and expires_at > now()) >= 100 then
    raise exception 'Invitation limit reached' using errcode = '23514';
  end if;
  insert into saints_private.organization_team_invites (organization_id, email, token_hash, created_by, expires_at)
    values (p_org, email_address, sha256(convert_to(invite_token, 'UTF8')), actor, now() + interval '7 days');
  insert into saints_private.organization_access_events (organization_id, actor_id, action) values (p_org, actor, 'invited');
  return invite_token;
end;
$$;

create function public.accept_studio_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  invitation saints_private.organization_team_invites%rowtype;
  digest_value bytea;
  studio_id uuid;
begin
  if actor is null or p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;
  digest_value := sha256(convert_to(p_token, 'UTF8'));
  select organization_id into studio_id from saints_private.organization_team_invites where token_hash = digest_value;
  perform 1 from public.organizations where id = studio_id and segment = 'estetica_automotiva' for update;
  if not found then raise exception 'Invitation unavailable' using errcode = '42501'; end if;
  select * into invitation from saints_private.organization_team_invites
    where token_hash = digest_value and closed_at is null and expires_at > now() for update;
  if not found or not exists (select 1 from auth.users where id = actor and lower(email) = invitation.email and email_confirmed_at is not null)
  then raise exception 'Invitation unavailable' using errcode = '42501'; end if;
  if (select count(*) from public.organization_members where organization_id = studio_id) >= 100 then
    raise exception 'Membership limit reached' using errcode = '23514';
  end if;
  insert into public.organization_members (organization_id, user_id, role)
    values (studio_id, actor, 'member') on conflict (organization_id, user_id) do nothing;
  update saints_private.organization_team_invites set closed_at = now() where id = invitation.id;
  insert into saints_private.organization_access_events (organization_id, actor_id, member_id, action)
    values (studio_id, actor, actor, 'accepted');
  return studio_id;
end;
$$;

create function public.deactivate_studio_member(p_org uuid, p_member uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid;
begin
  perform 1 from public.organizations where id = p_org for update;
  actor := saints_private.require_studio_owner(p_org);
  delete from public.organization_members where organization_id = p_org and user_id = p_member and role = 'member';
  if not found then return false; end if;
  update saints_private.organization_team_invites set closed_at = now()
    where organization_id = p_org and closed_at is null and email = (select lower(email) from auth.users where id = p_member);
  insert into saints_private.organization_access_events (organization_id, actor_id, member_id, action)
    values (p_org, actor, p_member, 'deactivated');
  return true;
end;
$$;

revoke all on function public.is_saints_operator(), public.manage_studio_access(uuid,text,text),
  public.read_studio_team(uuid), public.invite_studio_member(uuid,text), public.accept_studio_invite(text),
  public.deactivate_studio_member(uuid,uuid) from public, anon, authenticated;
grant execute on function public.is_saints_operator(), public.manage_studio_access(uuid,text,text),
  public.read_studio_team(uuid), public.invite_studio_member(uuid,text), public.accept_studio_invite(text),
  public.deactivate_studio_member(uuid,uuid) to authenticated;

-- The segment grants business settings only to its owner. General workspaces retain their existing roles.
create policy studio_profile_settings on public.organization_business_profiles
  as restrictive for all to authenticated using (exists (
    select 1 from public.organization_members m join public.organizations o on o.id = m.organization_id
    where m.organization_id = organization_business_profiles.organization_id and m.user_id = (select auth.uid())
      and (o.segment is null or m.role = 'owner')
  ));
create policy studio_capture_settings on public.capture_pages
  as restrictive for select to authenticated using (exists (
    select 1 from public.organization_members m join public.organizations o on o.id = m.organization_id
    where m.organization_id = capture_pages.organization_id and m.user_id = (select auth.uid())
      and (o.segment is null or m.role = 'owner')
  ));
