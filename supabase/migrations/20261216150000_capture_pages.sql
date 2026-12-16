alter table public.organization_business_profiles
  add column if not exists location text not null default '' check (char_length(location) <= 300),
  add column whatsapp_number text not null default '' check (whatsapp_number = '' or whatsapp_number ~ '^[+][1-9][0-9]{7,14}$'),
  add column whatsapp_message text not null default '' check (char_length(whatsapp_message) <= 240),
  add column capture_revision integer not null default 1;

grant insert (location, whatsapp_number, whatsapp_message), update (location, whatsapp_number, whatsapp_message)
on public.organization_business_profiles to authenticated;

create function saints_private.bump_capture_profile_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.business_name, new.services, new.hours, new.location, new.whatsapp_number, new.whatsapp_message)
     is distinct from (old.business_name, old.services, old.hours, old.location, old.whatsapp_number, old.whatsapp_message) then
    new.capture_revision := old.capture_revision + 1;
  end if;
  return new;
end
$$;
revoke all on function saints_private.bump_capture_profile_revision() from public, anon, authenticated;
create trigger capture_profile_revision before update on public.organization_business_profiles
for each row execute function saints_private.bump_capture_profile_revision();

create table public.capture_pages (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  slug text unique check (slug ~ '^p-[a-f0-9]{24}$' and slug not in ('app','demo','login','api','register','admin','settings','p')),
  status text not null default 'draft' check (status in ('draft','approved','published','withdrawn')),
  revision integer not null default 0,
  approved_revision integer,
  approved_snapshot jsonb,
  published_revision integer,
  published_snapshot jsonb,
  published_at timestamptz,
  published_by uuid references auth.users(id) on delete set null,
  check ((status = 'published') = (published_snapshot is not null)),
  check (status <> 'published' or (slug is not null and published_revision is not null))
);

create table public.capture_daily_totals (
  organization_id uuid not null references public.capture_pages(organization_id) on delete cascade,
  day date not null,
  visits integer not null default 0 check (visits >= 0),
  whatsapp_clicks integer not null default 0 check (whatsapp_clicks >= 0),
  primary key (organization_id, day)
);

alter table public.capture_pages enable row level security;
alter table public.capture_daily_totals enable row level security;
revoke all on public.capture_pages, public.capture_daily_totals from public, anon, authenticated;
grant select on public.capture_pages, public.capture_daily_totals to authenticated;
create policy "Members read capture settings" on public.capture_pages for select to authenticated using (
  exists (select 1 from public.organization_members m where m.organization_id = capture_pages.organization_id and m.user_id = (select auth.uid()))
);
create policy "Members read capture totals" on public.capture_daily_totals for select to authenticated using (
  exists (select 1 from public.organization_members m where m.organization_id = capture_daily_totals.organization_id and m.user_id = (select auth.uid()))
);

create function public.change_capture_page(
  requested_org uuid, operation text, expected_page integer, expected_profile integer, candidate_slug text default null
) returns public.capture_pages
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  profile public.organization_business_profiles;
  page public.capture_pages;
begin
  perform m.user_id from public.organization_members m where m.organization_id = requested_org
    and m.user_id = actor and m.role in ('owner','admin') for share;
  if not found then raise exception 'Workspace administrator required' using errcode = '42501'; end if;
  if operation not in ('approve','publish','withdraw') or operation is null then
    raise exception 'Invalid operation' using errcode = '22023';
  end if;

  select * into profile from public.organization_business_profiles where organization_id = requested_org for share;
  if operation <> 'withdraw' and
      (profile.organization_id is null or profile.capture_revision is distinct from expected_profile) then
    raise exception 'Profile changed' using errcode = '40001';
  end if;
  insert into public.capture_pages (organization_id) values (requested_org) on conflict do nothing;
  select * into page from public.capture_pages where organization_id = requested_org for update;
  if page.revision is distinct from expected_page then raise exception 'Page changed' using errcode = '40001'; end if;

  if operation = 'approve' then
    update public.capture_pages set
      approved_revision = profile.capture_revision,
      approved_snapshot = jsonb_build_object(
        'business_name', profile.business_name, 'services', profile.services, 'hours', profile.hours,
        'location', profile.location, 'whatsapp_number', profile.whatsapp_number, 'whatsapp_message', profile.whatsapp_message
      ),
      status = case when page.status in ('published','withdrawn') then page.status else 'approved' end,
      revision = page.revision + 1
    where organization_id = requested_org returning * into page;
  elsif operation = 'publish' then
    if page.approved_revision is distinct from profile.capture_revision
        or coalesce(page.approved_snapshot ->> 'whatsapp_number', '') = '' then
      raise exception 'Current approval and WhatsApp required' using errcode = '22023';
    end if;
    update public.capture_pages set slug = coalesce(page.slug, candidate_slug),
      status = 'published', published_revision = page.approved_revision, published_snapshot = page.approved_snapshot,
      published_at = clock_timestamp(), published_by = actor, revision = page.revision + 1
    where organization_id = requested_org returning * into page;
  else
    if page.status <> 'published' then raise exception 'Page is offline' using errcode = '22023'; end if;
    update public.capture_pages set status = 'withdrawn', published_snapshot = null, revision = page.revision + 1
    where organization_id = requested_org returning * into page;
  end if;
  return page;
end
$$;
revoke all on function public.change_capture_page(uuid,text,integer,integer,text) from public, anon, authenticated;
grant execute on function public.change_capture_page(uuid,text,integer,integer,text) to authenticated;

create function public.read_published_capture_page(requested_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select published_snapshot from public.capture_pages where slug = requested_slug and status = 'published'
$$;
revoke all on function public.read_published_capture_page(text) from public, anon, authenticated;
grant execute on function public.read_published_capture_page(text) to anon, authenticated;

create function public.record_capture_event(requested_slug text, event_kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
  local_day date;
begin
  if event_kind is null or event_kind not in ('visit','whatsapp_click') then
    raise exception 'Invalid event' using errcode = '22023';
  end if;
  select p.organization_id, (clock_timestamp() at time zone o.time_zone)::date into org, local_day
  from public.capture_pages p join public.organizations o on o.id = p.organization_id
  where p.slug = requested_slug and p.status = 'published' for share of p;
  if not found then return false; end if;
  insert into public.capture_daily_totals as totals (organization_id, day, visits, whatsapp_clicks)
  values (org, local_day, (event_kind = 'visit')::integer, (event_kind = 'whatsapp_click')::integer)
  on conflict (organization_id, day) do update set
    visits = totals.visits + excluded.visits, whatsapp_clicks = totals.whatsapp_clicks + excluded.whatsapp_clicks;
  return true;
end
$$;
revoke all on function public.record_capture_event(text,text) from public, anon, authenticated;
grant execute on function public.record_capture_event(text,text) to service_role;

create function public.read_capture_totals(requested_org uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('visits', coalesce(sum(visits), 0), 'whatsapp_clicks', coalesce(sum(whatsapp_clicks), 0))
  from public.capture_daily_totals where organization_id = requested_org
$$;
revoke all on function public.read_capture_totals(uuid) from public, anon, authenticated;
grant execute on function public.read_capture_totals(uuid) to authenticated;
