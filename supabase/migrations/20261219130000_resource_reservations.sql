create extension if not exists btree_gist;

create table public.organization_resource_reservations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  resource_id uuid not null,
  kind text not null check (kind in ('reservation', 'block')),
  status text not null check (status in (
    'pending_confirmation',
    'confirmed',
    'in_progress',
    'rescheduled',
    'no_show',
    'cancelled',
    'completed',
    'blocked'
  )),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  slot_range tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  contact_id uuid,
  asset_id uuid,
  service_id uuid,
  quote_document_id uuid,
  service_description text not null default '' check (char_length(service_description) <= 1200),
  operational_notes text not null default '' check (char_length(operational_notes) <= 1200),
  block_reason text not null default '' check (char_length(block_reason) <= 400),
  rescheduled_from_id uuid,
  revision integer not null default 1 check (revision > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (organization_id, id),
  check (ends_at > starts_at),
  check (
    (
      kind = 'reservation'
      and contact_id is not null
      and asset_id is not null
      and service_id is not null
      and btrim(service_description) <> ''
      and block_reason = ''
      and status in ('pending_confirmation', 'confirmed', 'in_progress', 'rescheduled', 'no_show', 'cancelled', 'completed')
    )
    or (
      kind = 'block'
      and contact_id is null
      and asset_id is null
      and service_id is null
      and quote_document_id is null
      and service_description = ''
      and btrim(block_reason) <> ''
      and status in ('blocked', 'rescheduled', 'cancelled')
    )
  ),
  foreign key (organization_id, resource_id)
    references public.organization_schedulable_resources (organization_id, id),
  foreign key (organization_id, contact_id)
    references public.commercial_contacts (organization_id, id),
  foreign key (organization_id, contact_id, asset_id)
    references public.customer_assets (organization_id, contact_id, id),
  foreign key (organization_id, service_id)
    references public.organization_service_catalog (organization_id, id),
  foreign key (organization_id, quote_document_id)
    references public.commercial_documents (organization_id, id),
  foreign key (organization_id, rescheduled_from_id)
    references public.organization_resource_reservations (organization_id, id),
  constraint organization_resource_reservations_no_overlap
    exclude using gist (
      organization_id with =,
      resource_id with =,
      slot_range with &&
    ) where (status in ('pending_confirmation', 'confirmed', 'in_progress', 'blocked'))
);

create index organization_resource_reservations_window
  on public.organization_resource_reservations (organization_id, starts_at, ends_at, id);
create index organization_resource_reservations_resource
  on public.organization_resource_reservations (organization_id, resource_id, starts_at, id);
create index organization_resource_reservations_quote
  on public.organization_resource_reservations (organization_id, quote_document_id)
  where quote_document_id is not null;

create table public.organization_resource_reservation_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  reservation_id uuid not null,
  action text not null check (action in (
    'created',
    'confirmed',
    'started',
    'rescheduled',
    'no_show',
    'cancelled',
    'completed',
    'details_updated'
  )),
  actor_id uuid references auth.users(id) on delete set null,
  previous_status text check (previous_status in (
    'pending_confirmation',
    'confirmed',
    'in_progress',
    'rescheduled',
    'no_show',
    'cancelled',
    'completed',
    'blocked'
  )),
  next_status text not null check (next_status in (
    'pending_confirmation',
    'confirmed',
    'in_progress',
    'rescheduled',
    'no_show',
    'cancelled',
    'completed',
    'blocked'
  )),
  previous_resource_id uuid,
  next_resource_id uuid,
  previous_starts_at timestamptz,
  previous_ends_at timestamptz,
  next_starts_at timestamptz,
  next_ends_at timestamptz,
  note text not null default '' check (char_length(note) <= 400),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (organization_id, reservation_id)
    references public.organization_resource_reservations (organization_id, id) on delete cascade
);

create index organization_resource_reservation_events_list
  on public.organization_resource_reservation_events (organization_id, reservation_id, created_at asc, id);

alter table public.organization_resource_reservations enable row level security;
alter table public.organization_resource_reservation_events enable row level security;

revoke all on public.organization_resource_reservations, public.organization_resource_reservation_events
  from public, anon, authenticated;

grant select on public.organization_resource_reservations, public.organization_resource_reservation_events
  to authenticated;

create policy reservation_read on public.organization_resource_reservations
  for select to authenticated
  using (exists (
    select 1
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = organization_resource_reservations.organization_id
      and m.user_id = (select auth.uid())
      and o.segment = 'estetica_automotiva'
  ));

create policy reservation_event_read on public.organization_resource_reservation_events
  for select to authenticated
  using (exists (
    select 1
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = organization_resource_reservation_events.organization_id
      and m.user_id = (select auth.uid())
      and o.segment = 'estetica_automotiva'
  ));

create function saints_private.agenda_writer(p_org uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or not exists (
    select 1
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = p_org
      and m.user_id = actor
      and o.segment = 'estetica_automotiva'
      and m.role in ('owner', 'member')
  ) then
    raise sqlstate '42501';
  end if;
  return actor;
end;
$$;
revoke all on function saints_private.agenda_writer(uuid) from public, anon, authenticated;

create function public.create_resource_reservation(
  p_org uuid,
  p_resource_id uuid,
  p_kind text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_contact_id uuid default null,
  p_asset_id uuid default null,
  p_service_id uuid default null,
  p_quote_document_id uuid default null,
  p_service_description text default '',
  p_operational_notes text default '',
  p_block_reason text default '',
  p_initial_status text default 'pending_confirmation'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := saints_private.agenda_writer(p_org);
  v_status text;
  v_desc text := btrim(coalesce(p_service_description, ''));
  v_notes text := btrim(coalesce(p_operational_notes, ''));
  v_reason text := btrim(coalesce(p_block_reason, ''));
  v_quote public.commercial_documents;
  v_id uuid;
begin
  if p_resource_id is null or p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise sqlstate '23514';
  end if;

  if p_kind not in ('reservation', 'block') then
    raise sqlstate '23514';
  end if;

  perform 1
  from public.organization_schedulable_resources r
  where r.organization_id = p_org and r.id = p_resource_id and r.active
  for share;
  if not found then
    raise sqlstate 'P0002';
  end if;

  if p_kind = 'block' then
    if p_contact_id is not null or p_asset_id is not null or p_service_id is not null or p_quote_document_id is not null then
      raise sqlstate '23514';
    end if;
    if v_reason = '' or char_length(v_reason) > 400 or char_length(v_notes) > 1200 then
      raise sqlstate '23514';
    end if;
    v_status := 'blocked';
    v_desc := '';
  else
    if p_contact_id is null or p_asset_id is null or p_service_id is null then
      raise sqlstate '23514';
    end if;
    if v_desc = '' or char_length(v_desc) > 1200 or char_length(v_notes) > 1200 then
      raise sqlstate '23514';
    end if;
    if p_initial_status not in ('pending_confirmation', 'confirmed') then
      raise sqlstate '23514';
    end if;
    v_status := p_initial_status;
    v_reason := '';

    perform 1
    from public.commercial_contacts c
    where c.organization_id = p_org and c.id = p_contact_id and c.archived_at is null
    for share;
    if not found then
      raise sqlstate 'P0002';
    end if;

    perform 1
    from public.customer_assets a
    where a.organization_id = p_org and a.contact_id = p_contact_id and a.id = p_asset_id
    for share;
    if not found then
      raise sqlstate 'P0002';
    end if;

    perform 1
    from public.organization_service_catalog s
    where s.organization_id = p_org and s.id = p_service_id and s.active
    for share;
    if not found then
      raise sqlstate 'P0002';
    end if;

    if p_quote_document_id is not null then
      select * into v_quote
      from public.commercial_documents d
      where d.organization_id = p_org and d.id = p_quote_document_id and d.quote_asset_id is not null
      for share;
      if not found then
        raise sqlstate 'P0002';
      end if;
      if v_quote.quote_decision is distinct from 'approved' then
        raise sqlstate 'P0422';
      end if;
      if v_quote.contact_id is distinct from p_contact_id or v_quote.quote_asset_id is distinct from p_asset_id then
        raise sqlstate '23514';
      end if;
    end if;
  end if;

  insert into public.organization_resource_reservations (
    organization_id, resource_id, kind, status, starts_at, ends_at,
    contact_id, asset_id, service_id, quote_document_id,
    service_description, operational_notes, block_reason, created_by
  ) values (
    p_org, p_resource_id, p_kind, v_status, p_starts_at, p_ends_at,
    p_contact_id, p_asset_id, p_service_id, p_quote_document_id,
    v_desc, v_notes, v_reason, actor
  )
  returning id into v_id;

  insert into public.organization_resource_reservation_events (
    organization_id, reservation_id, action, actor_id,
    previous_status, next_status,
    next_resource_id, next_starts_at, next_ends_at,
    note
  ) values (
    p_org, v_id, 'created', actor,
    null, v_status,
    p_resource_id, p_starts_at, p_ends_at,
    case when p_kind = 'block' then v_reason else '' end
  );

  return v_id;
end;
$$;

create function public.transition_resource_reservation(
  p_org uuid,
  p_reservation_id uuid,
  p_action text,
  p_expected_revision integer,
  p_resource_id uuid default null,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_service_description text default null,
  p_operational_notes text default null,
  p_block_reason text default null,
  p_note text default ''
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := saints_private.agenda_writer(p_org);
  current_row public.organization_resource_reservations;
  v_note text := btrim(coalesce(p_note, ''));
  v_stamp timestamptz := clock_timestamp();
  v_next_status text;
  v_event_action text;
  v_target_resource uuid;
  v_new_id uuid;
  v_next_desc text;
  v_next_notes text;
  v_next_reason text;
begin
  if p_reservation_id is null or p_expected_revision is null or p_expected_revision < 1 or char_length(v_note) > 400 then
    raise sqlstate '23514';
  end if;

  if p_action not in ('confirm', 'start', 'reschedule', 'no_show', 'cancel', 'complete', 'update_details') then
    raise sqlstate '23514';
  end if;

  select * into current_row
  from public.organization_resource_reservations r
  where r.organization_id = p_org and r.id = p_reservation_id
  for update;
  if not found then
    raise sqlstate 'P0002';
  end if;

  if current_row.revision is distinct from p_expected_revision then
    raise sqlstate '40001';
  end if;

  if current_row.status not in ('pending_confirmation', 'confirmed', 'in_progress', 'blocked')
     and not (p_action = 'cancel' and current_row.status = 'no_show') then
    raise sqlstate '40001';
  end if;

  if p_action = 'reschedule' then
    if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
      raise sqlstate '23514';
    end if;
    v_target_resource := coalesce(p_resource_id, current_row.resource_id);
    perform 1
    from public.organization_schedulable_resources r
    where r.organization_id = p_org and r.id = v_target_resource and r.active
    for share;
    if not found then
      raise sqlstate 'P0002';
    end if;

    update public.organization_resource_reservations
    set status = 'cancelled',
        revision = current_row.revision + 1,
        updated_at = v_stamp
    where organization_id = p_org and id = current_row.id;

    insert into public.organization_resource_reservation_events (
      organization_id, reservation_id, action, actor_id,
      previous_status, next_status,
      previous_resource_id, next_resource_id,
      previous_starts_at, previous_ends_at,
      next_starts_at, next_ends_at,
      note
    ) values (
      p_org, current_row.id, 'cancelled', actor,
      current_row.status, 'cancelled',
      current_row.resource_id, v_target_resource,
      current_row.starts_at, current_row.ends_at,
      p_starts_at, p_ends_at,
      v_note
    );

    v_next_status := case when current_row.kind = 'block' then 'blocked' else 'pending_confirmation' end;

    insert into public.organization_resource_reservations (
      organization_id, resource_id, kind, status, starts_at, ends_at,
      contact_id, asset_id, service_id, quote_document_id,
      service_description, operational_notes, block_reason,
      rescheduled_from_id, created_by, created_at, updated_at
    ) values (
      p_org, v_target_resource, current_row.kind, v_next_status, p_starts_at, p_ends_at,
      current_row.contact_id, current_row.asset_id, current_row.service_id, current_row.quote_document_id,
      current_row.service_description, current_row.operational_notes, current_row.block_reason,
      current_row.id, actor, v_stamp, v_stamp
    )
    returning id into v_new_id;

    insert into public.organization_resource_reservation_events (
      organization_id, reservation_id, action, actor_id,
      previous_status, next_status,
      previous_resource_id, next_resource_id,
      previous_starts_at, previous_ends_at,
      next_starts_at, next_ends_at,
      note
    ) values (
      p_org, v_new_id, 'created', actor,
      null, v_next_status,
      current_row.resource_id, v_target_resource,
      current_row.starts_at, current_row.ends_at,
      p_starts_at, p_ends_at,
      v_note
    );

    return jsonb_build_object(
      'id', v_new_id,
      'previous_id', current_row.id,
      'status', v_next_status,
      'revision', 1
    );
  end if;

  if p_action = 'update_details' then
    if current_row.kind = 'block' then
      v_next_reason := case when p_block_reason is null then current_row.block_reason else btrim(p_block_reason) end;
      v_next_notes := case when p_operational_notes is null then current_row.operational_notes else btrim(p_operational_notes) end;
      if v_next_reason = '' or char_length(v_next_reason) > 400 or char_length(v_next_notes) > 1200 then
        raise sqlstate '23514';
      end if;
      v_next_desc := '';
    else
      v_next_desc := case when p_service_description is null then current_row.service_description else btrim(p_service_description) end;
      v_next_notes := case when p_operational_notes is null then current_row.operational_notes else btrim(p_operational_notes) end;
      if v_next_desc = '' or char_length(v_next_desc) > 1200 or char_length(v_next_notes) > 1200 then
        raise sqlstate '23514';
      end if;
      v_next_reason := '';
    end if;

    update public.organization_resource_reservations
    set service_description = v_next_desc,
        operational_notes = v_next_notes,
        block_reason = v_next_reason,
        revision = current_row.revision + 1,
        updated_at = v_stamp
    where organization_id = p_org and id = current_row.id;

    insert into public.organization_resource_reservation_events (
      organization_id, reservation_id, action, actor_id,
      previous_status, next_status, note
    ) values (
      p_org, current_row.id, 'details_updated', actor,
      current_row.status, current_row.status, v_note
    );

    return jsonb_build_object(
      'id', current_row.id,
      'status', current_row.status,
      'revision', current_row.revision + 1
    );
  end if;

  if p_action = 'confirm' then
    if current_row.kind <> 'reservation' or current_row.status <> 'pending_confirmation' then
      raise sqlstate '40001';
    end if;
    v_next_status := 'confirmed';
    v_event_action := 'confirmed';
  elsif p_action = 'start' then
    if current_row.kind <> 'reservation' or current_row.status <> 'confirmed' then
      raise sqlstate '40001';
    end if;
    v_next_status := 'in_progress';
    v_event_action := 'started';
  elsif p_action = 'no_show' then
    if current_row.kind <> 'reservation' then
      raise sqlstate '40001';
    end if;
    v_next_status := 'no_show';
    v_event_action := 'no_show';
  elsif p_action = 'complete' then
    if current_row.kind <> 'reservation' then
      raise sqlstate '40001';
    end if;
    v_next_status := 'completed';
    v_event_action := 'completed';
  elsif p_action = 'cancel' then
    v_next_status := 'cancelled';
    v_event_action := 'cancelled';
  end if;

  update public.organization_resource_reservations
  set status = v_next_status,
      revision = current_row.revision + 1,
      updated_at = v_stamp
  where organization_id = p_org and id = current_row.id;

  insert into public.organization_resource_reservation_events (
    organization_id, reservation_id, action, actor_id,
    previous_status, next_status, note
  ) values (
    p_org, current_row.id, v_event_action, actor,
    current_row.status, v_next_status, v_note
  );

  return jsonb_build_object(
    'id', current_row.id,
    'status', v_next_status,
    'revision', current_row.revision + 1
  );
end;
$$;

revoke all on function public.create_resource_reservation(
  uuid, uuid, text, timestamptz, timestamptz, uuid, uuid, uuid, uuid, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.create_resource_reservation(
  uuid, uuid, text, timestamptz, timestamptz, uuid, uuid, uuid, uuid, text, text, text, text
) to authenticated;

revoke all on function public.transition_resource_reservation(
  uuid, uuid, text, integer, uuid, timestamptz, timestamptz, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.transition_resource_reservation(
  uuid, uuid, text, integer, uuid, timestamptz, timestamptz, text, text, text, text
) to authenticated;
