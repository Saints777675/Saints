create function saints_private.valid_google_review_url(target text) returns boolean
language sql immutable set search_path = '' as $$
  select target is not null and length(target) <= 300 and (
    target ~ '^https://g\.page/r/[A-Za-z0-9_-]{3,80}/review$'
    or target ~ '^https://search\.google\.com/local/writereview\?placeid=[A-Za-z0-9_-]{10,120}$'
  );
$$;
revoke all on function saints_private.valid_google_review_url(text) from public, anon, authenticated;
grant execute on function saints_private.valid_google_review_url(text) to authenticated;

alter table public.organization_business_profiles
  add column google_review_url text not null default ''
    check (google_review_url = '' or saints_private.valid_google_review_url(google_review_url)),
  add column google_reviews_enabled boolean not null default false,
  add column google_reviews_min_interval_days integer not null default 30
    check (google_reviews_min_interval_days between 1 and 365),
  add column google_reviews_auto_on_won boolean not null default false,
  add constraint business_profile_google_reviews_url_required
    check (not google_reviews_enabled or google_review_url <> '');

grant insert (
  google_review_url, google_reviews_enabled, google_reviews_min_interval_days, google_reviews_auto_on_won
), update (
  google_review_url, google_reviews_enabled, google_reviews_min_interval_days, google_reviews_auto_on_won
) on public.organization_business_profiles to authenticated;

create table public.google_review_opt_outs (
  organization_id uuid not null,
  contact_id uuid not null,
  reason text not null default '' check (char_length(reason) <= 240),
  actor_id uuid references auth.users(id) on delete set null,
  opted_out_at timestamptz not null default clock_timestamp(),
  primary key (organization_id, contact_id),
  foreign key (organization_id, contact_id)
    references public.commercial_contacts(organization_id, id) on delete cascade
);

create table public.google_review_invites (
  id uuid not null default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  crm_id uuid not null,
  opportunity_id uuid not null,
  contact_id uuid,
  contact_label text not null default '' check (char_length(contact_label) <= 90),
  opportunity_title text not null check (char_length(btrim(opportunity_title)) between 1 and 120),
  idempotency_key uuid not null,
  public_token text not null unique check (public_token ~ '^[a-f0-9]{32,64}$'),
  channel text not null check (channel in ('manual', 'simulated')),
  status text not null check (status in ('pending', 'sent', 'failed', 'cancelled')),
  invite_text text not null check (char_length(btrim(invite_text)) between 10 and 1200),
  destination_url text not null check (saints_private.valid_google_review_url(destination_url)),
  confirmed_by uuid references auth.users(id) on delete set null,
  confirmed_by_label text not null default '' check (char_length(confirmed_by_label) <= 90),
  confirmed_at timestamptz,
  sent_at timestamptz,
  failure_reason text not null default '' check (char_length(failure_reason) <= 240),
  click_count integer not null default 0 check (click_count >= 0),
  last_clicked_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (id),
  unique (organization_id, id),
  unique (organization_id, idempotency_key),
  foreign key (organization_id, crm_id, opportunity_id)
    references public.crm_opportunities(organization_id, crm_id, id) on delete cascade,
  foreign key (organization_id, contact_id)
    references public.commercial_contacts(organization_id, id) on delete set null
);

create unique index google_review_invite_one_active_per_deal
  on public.google_review_invites (organization_id, opportunity_id)
  where status <> 'cancelled';
create index google_review_invites_history_idx
  on public.google_review_invites (organization_id, created_at desc, id);
create index google_review_invites_contact_idx
  on public.google_review_invites (organization_id, contact_id, created_at desc)
  where contact_id is not null and status <> 'cancelled';

create table public.google_review_private_feedback (
  id uuid not null default gen_random_uuid(),
  organization_id uuid not null,
  invite_id uuid not null,
  contact_id uuid,
  category text not null check (char_length(btrim(category)) between 1 and 60),
  message text not null check (char_length(btrim(message)) between 10 and 1000),
  created_at timestamptz not null default clock_timestamp(),
  primary key (id),
  unique (organization_id, invite_id),
  foreign key (organization_id, invite_id)
    references public.google_review_invites(organization_id, id) on delete cascade,
  foreign key (organization_id, contact_id)
    references public.commercial_contacts(organization_id, id) on delete set null
);

create index google_review_private_feedback_org_idx
  on public.google_review_private_feedback (organization_id, created_at desc, id);

create table public.google_review_snapshots (
  id uuid not null default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  recorded_on date not null check (recorded_on between date '1900-01-01' and date '9999-12-31'),
  public_review_count integer not null check (public_review_count between 0 and 10000000),
  source_note text not null default 'Perfil da Empresa no Google' check (char_length(btrim(source_note)) between 2 and 140),
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (id),
  unique (organization_id, recorded_on)
);

create index google_review_snapshots_org_idx
  on public.google_review_snapshots (organization_id, recorded_on desc);

alter table public.google_review_opt_outs enable row level security;
alter table public.google_review_invites enable row level security;
alter table public.google_review_private_feedback enable row level security;
alter table public.google_review_snapshots enable row level security;

revoke all on
  public.google_review_opt_outs,
  public.google_review_invites,
  public.google_review_private_feedback,
  public.google_review_snapshots
  from public, anon, authenticated;

grant select on
  public.google_review_opt_outs,
  public.google_review_invites,
  public.google_review_private_feedback,
  public.google_review_snapshots
  to authenticated;

create policy "Members read review opt-outs" on public.google_review_opt_outs
  for select to authenticated using (exists (
    select 1 from public.organization_members m
    where m.organization_id = google_review_opt_outs.organization_id and m.user_id = (select auth.uid())
  ));

create policy "Members read review invites" on public.google_review_invites
  for select to authenticated using (exists (
    select 1 from public.organization_members m
    where m.organization_id = google_review_invites.organization_id and m.user_id = (select auth.uid())
  ));

create policy "Members read private review feedback" on public.google_review_private_feedback
  for select to authenticated using (exists (
    select 1 from public.organization_members m
    where m.organization_id = google_review_private_feedback.organization_id and m.user_id = (select auth.uid())
  ));

create policy "Members read review snapshots" on public.google_review_snapshots
  for select to authenticated using (exists (
    select 1 from public.organization_members m
    where m.organization_id = google_review_snapshots.organization_id and m.user_id = (select auth.uid())
  ));

create function saints_private.review_actor_role(p_org uuid, p_actor uuid, p_admin_only boolean default false)
returns text language plpgsql set search_path = '' as $$
declare
  member_role text;
begin
  if p_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select m.role into member_role from public.organization_members m
  where m.organization_id = p_org and m.user_id = p_actor
    and ((p_admin_only and m.role in ('owner', 'admin')) or (not p_admin_only and m.role in ('owner', 'admin', 'member')))
  for share;
  if not found then
    raise exception 'Forbidden review operation' using errcode = '42501';
  end if;
  return member_role;
end;
$$;
revoke all on function saints_private.review_actor_role(uuid, uuid, boolean) from public, anon, authenticated;

create function public.create_google_review_invite(
  p_org uuid,
  p_crm_id uuid,
  p_opportunity_id uuid,
  p_idempotency_key uuid,
  p_channel text,
  p_status text,
  p_invite_text text,
  p_failure_reason text default '',
  p_public_token text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  actor_name text;
  deal public.crm_opportunities%rowtype;
  profile public.organization_business_profiles%rowtype;
  existing public.google_review_invites%rowtype;
  recent_invite timestamptz;
  token_value text;
  now_ts timestamptz := clock_timestamp();
  clean_text text := btrim(coalesce(p_invite_text, ''));
  clean_failure text := left(btrim(coalesce(p_failure_reason, '')), 240);
  created_row public.google_review_invites%rowtype;
begin
  if p_org is null or p_crm_id is null or p_opportunity_id is null or p_idempotency_key is null
    or p_channel not in ('manual', 'simulated')
    or p_status not in ('pending', 'sent', 'failed')
    or (p_public_token is not null and p_public_token !~ '^[a-f0-9]{32,64}$')
    or char_length(clean_text) not between 10 and 1200 then
    raise exception 'Invalid review invite parameters' using errcode = '22023';
  end if;

  perform saints_private.review_actor_role(p_org, actor, false);

  perform pg_advisory_xact_lock(hashtextextended(p_org::text || ':deal:' || p_opportunity_id::text, 0));

  select * into deal from public.crm_opportunities
  where organization_id = p_org and crm_id = p_crm_id and id = p_opportunity_id
  for update;
  if not found then
    raise exception 'Deal not found' using errcode = 'P0002';
  end if;
  if deal.outcome <> 'won' then
    raise exception 'Deal must be won before inviting review' using errcode = '23514';
  end if;

  select * into existing from public.google_review_invites
  where organization_id = p_org and idempotency_key = p_idempotency_key;
  if found then
    if existing.opportunity_id <> p_opportunity_id then
      raise exception 'Conflicting idempotency key' using errcode = '23505';
    end if;
    return to_jsonb(existing);
  end if;

  select * into existing from public.google_review_invites
  where organization_id = p_org and opportunity_id = p_opportunity_id and status <> 'cancelled';
  if found then
    return to_jsonb(existing);
  end if;

  select * into profile from public.organization_business_profiles
  where organization_id = p_org;
  if not found or not profile.google_reviews_enabled or not saints_private.valid_google_review_url(profile.google_review_url) then
    raise exception 'Google reviews not configured or disabled' using errcode = '23514';
  end if;

  if deal.contact_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_org::text || ':contact:' || deal.contact_id::text, 0));

    if exists (
      select 1 from public.google_review_opt_outs o
      where o.organization_id = p_org and o.contact_id = deal.contact_id
    ) then
      raise exception 'Contact opted out of review invites' using errcode = '23514';
    end if;

    select max(created_at) into recent_invite from public.google_review_invites
    where organization_id = p_org
      and contact_id = deal.contact_id
      and status <> 'cancelled'
      and created_at > now_ts - make_interval(days => profile.google_reviews_min_interval_days);
    if recent_invite is not null then
      raise exception 'Minimum interval between review invites not elapsed' using errcode = '23514';
    end if;
  end if;

  select coalesce(nullif(btrim(w.display_name), ''), 'Equipe') into actor_name
  from public.personal_workspaces w where w.owner_id = actor;

  token_value := coalesce(
    p_public_token,
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
  );

  insert into public.google_review_invites (
    organization_id, crm_id, opportunity_id, contact_id, contact_label, opportunity_title,
    idempotency_key, public_token, channel, status, invite_text, destination_url,
    confirmed_by, confirmed_by_label, confirmed_at, sent_at, failure_reason, created_at, updated_at
  ) values (
    p_org, p_crm_id, p_opportunity_id, deal.contact_id, left(coalesce(deal.contact, ''), 90), left(deal.title, 120),
    p_idempotency_key, token_value, p_channel, p_status, clean_text, profile.google_review_url,
    actor, left(coalesce(actor_name, 'Equipe'), 90), now_ts,
    case when p_status = 'sent' then now_ts else null end,
    case when p_status = 'failed' then coalesce(nullif(clean_failure, ''), 'Falha simulada no envio.') else '' end,
    now_ts, now_ts
  ) returning * into created_row;

  return to_jsonb(created_row);
end;
$$;
revoke all on function public.create_google_review_invite(uuid, uuid, uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_google_review_invite(uuid, uuid, uuid, uuid, text, text, text, text, text) to authenticated;

create function public.update_google_review_invite_status(
  p_org uuid,
  p_invite_id uuid,
  p_next_status text,
  p_channel text default null,
  p_failure_reason text default ''
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  actor_name text;
  invite public.google_review_invites%rowtype;
  now_ts timestamptz := clock_timestamp();
  clean_failure text := left(btrim(coalesce(p_failure_reason, '')), 240);
  target_channel text;
begin
  if p_org is null or p_invite_id is null or p_next_status not in ('sent', 'failed', 'cancelled') then
    raise exception 'Invalid review status transition' using errcode = '22023';
  end if;
  if p_channel is not null and p_channel not in ('manual', 'simulated') then
    raise exception 'Invalid review channel' using errcode = '22023';
  end if;

  perform saints_private.review_actor_role(p_org, actor, false);

  select * into invite from public.google_review_invites
  where organization_id = p_org and id = p_invite_id
  for update;
  if not found then
    raise exception 'Review invite not found' using errcode = 'P0002';
  end if;

  if p_next_status = 'cancelled' and invite.status not in ('pending', 'failed') then
    raise exception 'Only pending or failed invites can be cancelled' using errcode = '23514';
  end if;
  if p_next_status in ('sent', 'failed') and invite.status not in ('pending', 'failed') then
    if invite.status = p_next_status then
      return to_jsonb(invite);
    end if;
    raise exception 'Invite is already finalized' using errcode = '23514';
  end if;

  select coalesce(nullif(btrim(w.display_name), ''), 'Equipe') into actor_name
  from public.personal_workspaces w where w.owner_id = actor;
  target_channel := coalesce(p_channel, invite.channel);

  update public.google_review_invites set
    status = p_next_status,
    channel = target_channel,
    confirmed_by = actor,
    confirmed_by_label = left(coalesce(actor_name, 'Equipe'), 90),
    confirmed_at = now_ts,
    sent_at = case when p_next_status = 'sent' then now_ts else sent_at end,
    failure_reason = case
      when p_next_status = 'failed' then coalesce(nullif(clean_failure, ''), 'Falha simulada no envio.')
      else ''
    end,
    updated_at = now_ts
  where organization_id = p_org and id = p_invite_id
  returning * into invite;

  return to_jsonb(invite);
end;
$$;
revoke all on function public.update_google_review_invite_status(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.update_google_review_invite_status(uuid, uuid, text, text, text) to authenticated;

create function public.set_google_review_opt_out(
  p_org uuid,
  p_contact_id uuid,
  p_enabled boolean,
  p_reason text default ''
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if p_org is null or p_contact_id is null or p_enabled is null then
    raise exception 'Invalid opt-out input' using errcode = '22023';
  end if;
  perform saints_private.review_actor_role(p_org, actor, false);

  if not exists (
    select 1 from public.commercial_contacts c
    where c.organization_id = p_org and c.id = p_contact_id
  ) then
    raise exception 'Contact not found' using errcode = 'P0002';
  end if;

  if p_enabled then
    insert into public.google_review_opt_outs (organization_id, contact_id, reason, actor_id)
    values (p_org, p_contact_id, left(btrim(coalesce(p_reason, '')), 240), actor)
    on conflict (organization_id, contact_id) do update
      set reason = excluded.reason, actor_id = excluded.actor_id, opted_out_at = clock_timestamp();
  else
    delete from public.google_review_opt_outs
    where organization_id = p_org and contact_id = p_contact_id;
  end if;
  return p_enabled;
end;
$$;
revoke all on function public.set_google_review_opt_out(uuid, uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.set_google_review_opt_out(uuid, uuid, boolean, text) to authenticated;

create function public.delete_contact_review_history(
  p_org uuid,
  p_contact_id uuid
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  removed integer := 0;
begin
  if p_org is null or p_contact_id is null then
    raise exception 'Invalid contact history delete input' using errcode = '22023';
  end if;
  perform saints_private.review_actor_role(p_org, actor, true);

  if not exists (
    select 1 from public.commercial_contacts c
    where c.organization_id = p_org and c.id = p_contact_id
  ) then
    raise exception 'Contact not found' using errcode = 'P0002';
  end if;

  delete from public.google_review_private_feedback
  where organization_id = p_org and contact_id = p_contact_id;

  delete from public.google_review_invites
  where organization_id = p_org and contact_id = p_contact_id;
  get diagnostics removed = row_count;

  delete from public.google_review_opt_outs
  where organization_id = p_org and contact_id = p_contact_id;

  return removed;
end;
$$;
revoke all on function public.delete_contact_review_history(uuid, uuid) from public, anon, authenticated;
grant execute on function public.delete_contact_review_history(uuid, uuid) to authenticated;

create function public.record_google_review_snapshot(
  p_org uuid,
  p_recorded_on date,
  p_public_review_count integer,
  p_source_note text default 'Perfil da Empresa no Google'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  saved public.google_review_snapshots%rowtype;
  clean_note text := left(coalesce(nullif(btrim(p_source_note), ''), 'Perfil da Empresa no Google'), 140);
begin
  if p_org is null or p_recorded_on is null or p_public_review_count is null
    or p_public_review_count < 0 or p_public_review_count > 10000000 then
    raise exception 'Invalid snapshot input' using errcode = '22023';
  end if;
  perform saints_private.review_actor_role(p_org, actor, false);

  insert into public.google_review_snapshots (organization_id, recorded_on, public_review_count, source_note, actor_id)
  values (p_org, p_recorded_on, p_public_review_count, clean_note, actor)
  on conflict (organization_id, recorded_on) do update
    set public_review_count = excluded.public_review_count,
        source_note = excluded.source_note,
        actor_id = excluded.actor_id
  returning * into saved;

  return to_jsonb(saved);
end;
$$;
revoke all on function public.record_google_review_snapshot(uuid, date, integer, text) from public, anon, authenticated;
grant execute on function public.record_google_review_snapshot(uuid, date, integer, text) to authenticated;

create function public.resolve_google_review_click(p_token text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  invite public.google_review_invites%rowtype;
  profile public.organization_business_profiles%rowtype;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{32,64}$' then
    return null;
  end if;

  select * into invite from public.google_review_invites
  where public_token = p_token and status <> 'cancelled'
  for update;
  if not found then
    return null;
  end if;

  select * into profile from public.organization_business_profiles
  where organization_id = invite.organization_id;
  if not found or not profile.google_reviews_enabled
    or not saints_private.valid_google_review_url(profile.google_review_url)
    or profile.google_review_url <> invite.destination_url then
    return null;
  end if;

  update public.google_review_invites set
    click_count = click_count + 1,
    last_clicked_at = clock_timestamp(),
    updated_at = clock_timestamp()
  where id = invite.id;

  return profile.google_review_url;
end;
$$;
revoke all on function public.resolve_google_review_click(text) from public, anon, authenticated;
grant execute on function public.resolve_google_review_click(text) to anon, authenticated;

create function public.read_google_review_landing(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  invite public.google_review_invites%rowtype;
  profile public.organization_business_profiles%rowtype;
  has_feedback boolean;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{32,64}$' then
    return null;
  end if;

  select * into invite from public.google_review_invites
  where public_token = p_token and status <> 'cancelled';
  if not found then
    return null;
  end if;

  select * into profile from public.organization_business_profiles
  where organization_id = invite.organization_id;
  if not found or not profile.google_reviews_enabled
    or not saints_private.valid_google_review_url(profile.google_review_url)
    or profile.google_review_url <> invite.destination_url then
    return null;
  end if;

  select exists(
    select 1 from public.google_review_private_feedback f
    where f.organization_id = invite.organization_id and f.invite_id = invite.id
  ) into has_feedback;

  return jsonb_build_object(
    'business_name', profile.business_name,
    'destination_url', profile.google_review_url,
    'feedback_submitted', has_feedback
  );
end;
$$;
revoke all on function public.read_google_review_landing(text) from public, anon, authenticated;
grant execute on function public.read_google_review_landing(text) to anon, authenticated;

create function public.submit_google_review_private_feedback(
  p_token text,
  p_category text,
  p_message text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  invite public.google_review_invites%rowtype;
  profile public.organization_business_profiles%rowtype;
  clean_cat text := btrim(coalesce(p_category, ''));
  clean_msg text := btrim(coalesce(p_message, ''));
begin
  if p_token is null or p_token !~ '^[a-f0-9]{32,64}$'
    or char_length(clean_cat) not between 1 and 60
    or char_length(clean_msg) not between 10 and 1000 then
    raise exception 'Invalid private review feedback' using errcode = '22023';
  end if;

  select * into invite from public.google_review_invites
  where public_token = p_token and status <> 'cancelled'
  for update;
  if not found then
    raise exception 'Review invite not found' using errcode = 'P0002';
  end if;

  select * into profile from public.organization_business_profiles
  where organization_id = invite.organization_id;
  if not found or not profile.google_reviews_enabled
    or not saints_private.valid_google_review_url(profile.google_review_url) then
    raise exception 'Google reviews disabled' using errcode = '23514';
  end if;

  insert into public.google_review_private_feedback (
    organization_id, invite_id, contact_id, category, message
  ) values (
    invite.organization_id, invite.id, invite.contact_id, clean_cat, clean_msg
  ) on conflict (organization_id, invite_id) do nothing;

  return jsonb_build_object(
    'saved', true,
    'destination_url', profile.google_review_url
  );
end;
$$;
revoke all on function public.submit_google_review_private_feedback(text, text, text) from public, anon, authenticated;
grant execute on function public.submit_google_review_private_feedback(text, text, text) to anon, authenticated;
