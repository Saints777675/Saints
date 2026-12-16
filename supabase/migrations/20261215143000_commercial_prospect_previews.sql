create table public.commercial_prospect_previews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  lead_id uuid not null,
  source text not null check (source in ('instagram', 'maps')),
  source_url text not null check (
    length(source_url) <= 700 and (
      (source = 'instagram' and source_url ~ '^https://www[.]instagram[.]com/[a-z0-9_.]{1,30}/$')
      or (source = 'maps' and (
        source_url ~ '^https://www[.]google[.]com/maps/place/[^/?#[:space:]]+/(data=[!A-Za-z0-9_.:@,%+-]+)?$'
        or source_url ~ '^https://www[.]google[.]com/maps/search/[?]api=1&query=[A-Za-z0-9_%+.*-]+(&query_place_id=[A-Za-z0-9_-]{5,160})?$'
        or source_url ~ '^https://maps[.]google[.]com/[?]cid=[0-9]{1,20}$'
        or source_url ~ '^https://(maps[.]app[.]goo[.]gl/|goo[.]gl/maps/)[A-Za-z0-9_-]{4,100}/?$'
      ))
    )
  ),
  import_state text not null check (import_state in ('disabled', 'unavailable', 'simulated')),
  consulted_on date,
  business_name text not null default '' check (length(business_name) <= 120),
  services text not null default '' check (length(services) <= 1000),
  address text not null default '' check (length(address) <= 300),
  hours text not null default '' check (length(hours) <= 400),
  sourced_fields text[] not null default '{}' check (
    cardinality(sourced_fields) <= 4 and sourced_fields <@ array['business_name', 'services', 'address', 'hours']
  ),
  status text not null default 'draft' check (status in ('draft', 'reviewed')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  preparation_seconds integer generated always as (
    floor(extract(epoch from reviewed_at - created_at))::integer
  ) stored,
  mode text generated always as (
    case when status = 'reviewed' then
      case when cardinality(sourced_fields) > 0 then 'imported' else 'manual' end
    end
  ) stored,
  advanced_to_pilot boolean not null default false,
  unique (organization_id, lead_id),
  foreign key (organization_id, lead_id) references public.commercial_leads(organization_id, id) on delete cascade,
  check ((status = 'reviewed') = (reviewed_at is not null)),
  check (not advanced_to_pilot or status = 'reviewed'),
  check (
    (import_state = 'simulated' and consulted_on is not null)
    or (import_state <> 'simulated' and consulted_on is null and cardinality(sourced_fields) = 0)
  )
);

create function saints_private.review_commercial_prospect_preview() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.status = 'reviewed' then
    if (new.status, new.business_name, new.services, new.address, new.hours)
      is distinct from (old.status, old.business_name, old.services, old.address, old.hours) then
      raise exception 'Reviewed preview is immutable' using errcode = '23514';
    end if;
  elsif new.status = 'reviewed' then
    if btrim(new.business_name || new.services || new.address || new.hours) = '' then
      raise exception 'Review requires at least one value' using errcode = '23514';
    end if;
    new.reviewed_by := (select auth.uid());
    new.reviewed_at := greatest(clock_timestamp(), old.created_at);
    new.sourced_fields := array(
      select field from unnest(old.sourced_fields) as fields(field)
      where case field
        when 'business_name' then new.business_name = old.business_name and new.business_name <> ''
        when 'services' then new.services = old.services and new.services <> ''
        when 'address' then new.address = old.address and new.address <> ''
        when 'hours' then new.hours = old.hours and new.hours <> ''
        else false
      end
    );
  elsif (new.business_name, new.services, new.address, new.hours)
    is distinct from (old.business_name, old.services, old.address, old.hours) then
    raise exception 'Confirm the review when saving changes' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function saints_private.review_commercial_prospect_preview() from public, anon, authenticated;

create trigger commercial_prospect_preview_review before update on public.commercial_prospect_previews
for each row execute function saints_private.review_commercial_prospect_preview();

create function saints_private.check_commercial_prospect_preview_lead() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('role', true) = 'authenticated' then
    perform saints_private.commercial_writer(new.organization_id);
  end if;
  perform id from public.commercial_leads where organization_id = new.organization_id
    and id = new.lead_id and archived_at is null for share;
  if not found then
    raise exception 'Active lead required' using errcode = '23503';
  end if;
  return new;
end;
$$;
revoke all on function saints_private.check_commercial_prospect_preview_lead() from public, anon, authenticated;
create trigger commercial_prospect_preview_lead before insert on public.commercial_prospect_previews
for each row execute function saints_private.check_commercial_prospect_preview_lead();

alter table public.commercial_prospect_previews enable row level security;
revoke all on public.commercial_prospect_previews from public, anon, authenticated;
grant select, delete on public.commercial_prospect_previews to authenticated;
grant insert (organization_id, lead_id, source, source_url, import_state),
  update (business_name, services, address, hours, status, advanced_to_pilot)
on public.commercial_prospect_previews to authenticated;
create function public.create_simulated_prospect_preview(
  requested_organization uuid, requested_lead uuid, actor uuid, requested_source text,
  requested_url text, consultation date, values_from_source jsonb, field_origins text[]
) returns public.commercial_prospect_previews
language plpgsql security definer set search_path = '' as $$
declare created public.commercial_prospect_previews;
begin
  perform user_id from public.organization_members where organization_id = requested_organization
    and user_id = actor and role in ('owner', 'admin', 'member') for share;
  if not found then
    raise exception 'Workspace write required' using errcode = '42501';
  end if;
  insert into public.commercial_prospect_previews (
    organization_id, lead_id, source, source_url, import_state, consulted_on,
    business_name, services, address, hours, sourced_fields
  ) values (
    requested_organization, requested_lead, requested_source, requested_url, 'simulated', consultation,
    coalesce(values_from_source ->> 'business_name', ''), coalesce(values_from_source ->> 'services', ''),
    coalesce(values_from_source ->> 'address', ''), coalesce(values_from_source ->> 'hours', ''), field_origins
  ) returning * into created;
  return created;
end;
$$;
revoke all on function public.create_simulated_prospect_preview(uuid,uuid,uuid,text,text,date,jsonb,text[]) from public, anon, authenticated;
grant execute on function public.create_simulated_prospect_preview(uuid,uuid,uuid,text,text,date,jsonb,text[]) to service_role;

create policy "Authenticated editors create manual drafts" on public.commercial_prospect_previews
as restrictive for insert to authenticated with check (import_state in ('disabled', 'unavailable'));

create policy "Members read their reviewed prospect previews" on public.commercial_prospect_previews
for select to authenticated using (status = 'reviewed' and exists (
  select 1 from public.organization_members m where m.organization_id = commercial_prospect_previews.organization_id
    and m.user_id = (select auth.uid())
));

create policy "Editors manage their prospect previews" on public.commercial_prospect_previews
for all to authenticated using (exists (
  select 1 from public.organization_members m where m.organization_id = commercial_prospect_previews.organization_id
    and m.user_id = (select auth.uid()) and m.role in ('owner', 'admin', 'member')
)) with check (exists (
  select 1 from public.organization_members m where m.organization_id = commercial_prospect_previews.organization_id
    and m.user_id = (select auth.uid()) and m.role in ('owner', 'admin', 'member')
));
