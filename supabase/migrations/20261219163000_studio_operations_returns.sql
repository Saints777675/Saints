alter table public.customer_assets
  add column last_service_name text check (last_service_name is null or char_length(last_service_name) <= 120),
  add column last_service_at timestamptz,
  add column next_maintenance_on date;

create table public.organization_service_attendances (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  reservation_id uuid not null,
  resource_id uuid not null,
  contact_id uuid not null,
  asset_id uuid not null,
  service_id uuid not null,
  service_name text not null check (btrim(service_name) <> '' and char_length(service_name) <= 120),
  service_description text not null check (btrim(service_description) <> '' and char_length(service_description) <= 1200),
  stage text not null check (stage in ('arrived', 'in_progress', 'ready', 'delivered')),
  arrived_at timestamptz not null default clock_timestamp(),
  started_at timestamptz,
  ready_at timestamptz,
  delivered_at timestamptz,
  next_maintenance_on date,
  skip_maintenance_reason text not null default '' check (char_length(skip_maintenance_reason) <= 400),
  revision integer not null default 1 check (revision > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (organization_id, id),
  unique (organization_id, reservation_id),
  check (stage <> 'delivered' or next_maintenance_on is not null or btrim(skip_maintenance_reason) <> ''),
  check ((stage in ('in_progress', 'ready', 'delivered')) = (started_at is not null)),
  check ((stage in ('ready', 'delivered')) = (ready_at is not null)),
  check ((stage = 'delivered') = (delivered_at is not null)),
  foreign key (organization_id, reservation_id)
    references public.organization_resource_reservations (organization_id, id),
  foreign key (organization_id, resource_id)
    references public.organization_schedulable_resources (organization_id, id),
  foreign key (organization_id, contact_id)
    references public.commercial_contacts (organization_id, id),
  foreign key (organization_id, contact_id, asset_id)
    references public.customer_assets (organization_id, contact_id, id),
  foreign key (organization_id, service_id)
    references public.organization_service_catalog (organization_id, id)
);

create index organization_service_attendances_org_stage
  on public.organization_service_attendances (organization_id, stage, arrived_at desc, id);
create index organization_service_attendances_reservation
  on public.organization_service_attendances (organization_id, reservation_id);

create table public.organization_maintenance_returns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  attendance_id uuid not null,
  contact_id uuid not null,
  asset_id uuid not null,
  service_id uuid not null,
  service_name text not null check (btrim(service_name) <> '' and char_length(service_name) <= 120),
  due_on date not null,
  status text not null default 'pending' check (status in ('pending', 'contacted', 'completed')),
  contacted_at timestamptz,
  completed_at timestamptz,
  generated_reservation boolean not null default false,
  generated_reservation_id uuid,
  notes text not null default '' check (char_length(notes) <= 800),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (organization_id, id),
  unique (organization_id, attendance_id),
  check ((status = 'completed') = (completed_at is not null)),
  check (status <> 'contacted' or contacted_at is not null),
  check (not generated_reservation or status = 'completed'),
  check (generated_reservation_id is null or generated_reservation),
  foreign key (organization_id, attendance_id)
    references public.organization_service_attendances (organization_id, id),
  foreign key (organization_id, contact_id)
    references public.commercial_contacts (organization_id, id),
  foreign key (organization_id, contact_id, asset_id)
    references public.customer_assets (organization_id, contact_id, id),
  foreign key (organization_id, service_id)
    references public.organization_service_catalog (organization_id, id),
  foreign key (organization_id, generated_reservation_id)
    references public.organization_resource_reservations (organization_id, id)
);

create index organization_maintenance_returns_due
  on public.organization_maintenance_returns (organization_id, status, due_on asc, id);

alter table public.organization_service_attendances enable row level security;
alter table public.organization_maintenance_returns enable row level security;

revoke all on public.organization_service_attendances, public.organization_maintenance_returns
  from public, anon, authenticated;

grant select on public.organization_service_attendances, public.organization_maintenance_returns
  to authenticated;

create policy service_attendance_read on public.organization_service_attendances
  for select to authenticated
  using (exists (
    select 1
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = organization_service_attendances.organization_id
      and m.user_id = (select auth.uid())
      and o.segment = 'estetica_automotiva'
  ));

create policy maintenance_return_read on public.organization_maintenance_returns
  for select to authenticated
  using (exists (
    select 1
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = organization_maintenance_returns.organization_id
      and m.user_id = (select auth.uid())
      and o.segment = 'estetica_automotiva'
  ));

create function public.start_service_attendance(
  org uuid,
  reservation uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := saints_private.agenda_writer(org);
  v_res public.organization_resource_reservations;
  v_existing_id uuid;
  v_service_name text;
  v_stamp timestamptz := clock_timestamp();
  v_id uuid;
begin
  if reservation is null then
    raise sqlstate '23514';
  end if;

  select * into v_res
  from public.organization_resource_reservations r
  where r.organization_id = org and r.id = reservation
  for update;
  if not found then
    raise sqlstate 'P0002';
  end if;

  select a.id into v_existing_id
  from public.organization_service_attendances a
  where a.organization_id = org and a.reservation_id = reservation;
  if found then
    return v_existing_id;
  end if;

  if v_res.kind <> 'reservation' then
    raise sqlstate '23514';
  end if;

  if v_res.status <> 'confirmed' then
    raise sqlstate 'P0409';
  end if;

  select s.name into v_service_name
  from public.organization_service_catalog s
  where s.organization_id = org and s.id = v_res.service_id;
  if not found then
    raise sqlstate 'P0002';
  end if;

  insert into public.organization_service_attendances (
    organization_id, reservation_id, resource_id, contact_id, asset_id, service_id,
    service_name, service_description, stage, arrived_at, created_by, created_at, updated_at
  ) values (
    org, v_res.id, v_res.resource_id, v_res.contact_id, v_res.asset_id, v_res.service_id,
    v_service_name, v_res.service_description, 'arrived', v_stamp, actor, v_stamp, v_stamp
  )
  returning id into v_id;

  return v_id;
end;
$$;

create function public.advance_service_attendance(
  org uuid,
  attendance uuid,
  expected_revision integer,
  next_stage text,
  next_maintenance_on date default null,
  skip_reason text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := saints_private.agenda_writer(org);
  v_row public.organization_service_attendances;
  v_res public.organization_resource_reservations;
  v_stamp timestamptz := clock_timestamp();
  v_next_maint date := next_maintenance_on;
  v_skip_reason text := btrim(coalesce(skip_reason, ''));
  v_return_id uuid := null;
begin
  if attendance is null or expected_revision is null or expected_revision < 1 then
    raise sqlstate '23514';
  end if;

  if next_stage not in ('in_progress', 'ready', 'delivered') then
    raise sqlstate '23514';
  end if;

  if char_length(v_skip_reason) > 400 then
    raise sqlstate '23514';
  end if;

  select * into v_row
  from public.organization_service_attendances a
  where a.organization_id = org and a.id = attendance
  for update;
  if not found then
    raise sqlstate 'P0002';
  end if;

  if v_row.revision is distinct from expected_revision then
    raise sqlstate '40001';
  end if;

  if not (
    (v_row.stage = 'arrived' and next_stage = 'in_progress')
    or (v_row.stage = 'in_progress' and next_stage = 'ready')
    or (v_row.stage = 'ready' and next_stage = 'delivered')
  ) then
    raise sqlstate 'P0409';
  end if;

  if next_stage = 'in_progress' then
    update public.organization_service_attendances a
    set stage = 'in_progress',
        started_at = v_stamp,
        revision = v_row.revision + 1,
        updated_at = v_stamp
    where a.organization_id = org and a.id = v_row.id;

  elsif next_stage = 'ready' then
    update public.organization_service_attendances a
    set stage = 'ready',
        ready_at = v_stamp,
        revision = v_row.revision + 1,
        updated_at = v_stamp
    where a.organization_id = org and a.id = v_row.id;

  elsif next_stage = 'delivered' then
    if v_next_maint is null and v_skip_reason = '' then
      raise sqlstate 'P0422';
    end if;

    if v_next_maint is not null then
      v_skip_reason := '';
    end if;

    update public.organization_service_attendances a
    set stage = 'delivered',
        delivered_at = v_stamp,
        next_maintenance_on = v_next_maint,
        skip_maintenance_reason = v_skip_reason,
        revision = v_row.revision + 1,
        updated_at = v_stamp
    where a.organization_id = org and a.id = v_row.id;

    select * into v_res
    from public.organization_resource_reservations r
    where r.organization_id = org and r.id = v_row.reservation_id
    for update;
    if found and v_res.status <> 'completed' then
      update public.organization_resource_reservations r
      set status = 'completed',
          revision = v_res.revision + 1,
          updated_at = v_stamp
      where r.organization_id = org and r.id = v_res.id;

      insert into public.organization_resource_reservation_events (
        organization_id, reservation_id, action, actor_id,
        previous_status, next_status, note, created_at
      ) values (
        org, v_res.id, 'completed', actor,
        v_res.status, 'completed', 'Entrega registrada na operação do dia.', v_stamp
      );
    end if;

    update public.customer_assets ca
    set last_service_name = v_row.service_name,
        last_service_at = v_stamp,
        next_maintenance_on = v_next_maint
    where ca.organization_id = org
      and ca.contact_id = v_row.contact_id
      and ca.id = v_row.asset_id;

    if v_next_maint is not null then
      insert into public.organization_maintenance_returns (
        organization_id, attendance_id, contact_id, asset_id, service_id,
        service_name, due_on, status, created_at, updated_at
      ) values (
        org, v_row.id, v_row.contact_id, v_row.asset_id, v_row.service_id,
        v_row.service_name, v_next_maint, 'pending', v_stamp, v_stamp
      )
      returning id into v_return_id;
    end if;
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'stage', next_stage,
    'revision', v_row.revision + 1,
    'maintenance_return_id', v_return_id
  );
end;
$$;

create function public.update_maintenance_return(
  org uuid,
  return_id uuid,
  expected_revision integer,
  action text,
  generated_reservation boolean default false,
  generated_reservation_id uuid default null,
  notes text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := saints_private.agenda_writer(org);
  v_row public.organization_maintenance_returns;
  v_stamp timestamptz := clock_timestamp();
  v_notes text;
  v_gen_res boolean := coalesce(generated_reservation, false);
  v_gen_res_id uuid := generated_reservation_id;
begin
  perform actor;
  if return_id is null or expected_revision is null or expected_revision < 1 then
    raise sqlstate '23514';
  end if;

  if action not in ('mark_contacted', 'complete') then
    raise sqlstate '23514';
  end if;

  select * into v_row
  from public.organization_maintenance_returns r
  where r.organization_id = org and r.id = return_id
  for update;
  if not found then
    raise sqlstate 'P0002';
  end if;

  if v_row.revision is distinct from expected_revision then
    raise sqlstate '40001';
  end if;

  if v_row.status = 'completed' then
    raise sqlstate 'P0409';
  end if;

  v_notes := case when notes is null then v_row.notes else btrim(notes) end;
  if char_length(v_notes) > 800 then
    raise sqlstate '23514';
  end if;

  if action = 'mark_contacted' then
    update public.organization_maintenance_returns r
    set status = 'contacted',
        contacted_at = coalesce(v_row.contacted_at, v_stamp),
        notes = v_notes,
        revision = v_row.revision + 1,
        updated_at = v_stamp
    where r.organization_id = org and r.id = v_row.id;

    return jsonb_build_object(
      'id', v_row.id,
      'status', 'contacted',
      'revision', v_row.revision + 1,
      'generated_reservation', false
    );
  end if;

  if v_gen_res_id is not null then
    if not v_gen_res then
      raise sqlstate '23514';
    end if;

    perform 1
    from public.organization_resource_reservations res
    where res.organization_id = org and res.id = v_gen_res_id and res.kind = 'reservation'
    for share;
    if not found then
      raise sqlstate 'P0002';
    end if;
  end if;

  update public.organization_maintenance_returns r
  set status = 'completed',
      contacted_at = coalesce(v_row.contacted_at, v_stamp),
      completed_at = v_stamp,
      generated_reservation = v_gen_res,
      generated_reservation_id = v_gen_res_id,
      notes = v_notes,
      revision = v_row.revision + 1,
      updated_at = v_stamp
  where r.organization_id = org and r.id = v_row.id;

  return jsonb_build_object(
    'id', v_row.id,
    'status', 'completed',
    'revision', v_row.revision + 1,
    'generated_reservation', v_gen_res
  );
end;
$$;

revoke all on function public.start_service_attendance(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.start_service_attendance(uuid, uuid)
  to authenticated;

revoke all on function public.advance_service_attendance(uuid, uuid, integer, text, date, text)
  from public, anon, authenticated;
grant execute on function public.advance_service_attendance(uuid, uuid, integer, text, date, text)
  to authenticated;

revoke all on function public.update_maintenance_return(uuid, uuid, integer, text, boolean, uuid, text)
  from public, anon, authenticated;
grant execute on function public.update_maintenance_return(uuid, uuid, integer, text, boolean, uuid, text)
  to authenticated;
