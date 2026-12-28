alter table public.organization_service_attendances
  add column pre_existing_damage_notes text not null default '' check (char_length(pre_existing_damage_notes) <= 1200),
  add column promo_consent boolean not null default false,
  add column promo_consent_at timestamptz,
  add check (promo_consent or promo_consent_at is null);

create table public.organization_service_attendance_photos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  attendance_id uuid not null,
  phase text not null check (phase in ('entrada', 'entrega')),
  storage_path text not null unique check (
    btrim(storage_path) <> ''
    and char_length(storage_path) <= 400
    and storage_path ~ '^[0-9a-f-]+/[0-9a-f-]+/(entrada|entrega)/[0-9a-f-]+\.(jpg|png|webp)$'
  ),
  file_name text not null check (btrim(file_name) <> '' and char_length(file_name) <= 180),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  unique (organization_id, id),
  foreign key (organization_id, attendance_id)
    references public.organization_service_attendances (organization_id, id) on delete cascade
);

create index organization_service_attendance_photos_lookup
  on public.organization_service_attendance_photos (organization_id, attendance_id, phase, created_at asc, id asc);

alter table public.organization_service_attendance_photos enable row level security;

revoke all on public.organization_service_attendance_photos
  from public, anon, authenticated;

grant select on public.organization_service_attendance_photos
  to authenticated;

create policy service_attendance_photo_read on public.organization_service_attendance_photos
  for select to authenticated
  using (exists (
    select 1
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = organization_service_attendance_photos.organization_id
      and m.user_id = (select auth.uid())
      and o.segment = 'estetica_automotiva'
  ));

do $$
begin
  if to_regclass('storage.buckets') is not null then
    execute $sql$
      insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values (
        'studio-attendance-photos',
        'studio-attendance-photos',
        false,
        5242880,
        array['image/jpeg', 'image/png', 'image/webp']
      )
      on conflict (id) do update
      set public = excluded.public,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types
    $sql$;
  end if;

  if to_regclass('storage.objects') is not null then
    execute $sql$
      create policy studio_attendance_photos_select on storage.objects
        for select to authenticated
        using (
          bucket_id = 'studio-attendance-photos'
          and split_part(name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          and exists (
            select 1
            from public.organization_members m
            join public.organizations o on o.id = m.organization_id
            where m.organization_id = split_part(name, '/', 1)::uuid
              and m.user_id = (select auth.uid())
              and o.segment = 'estetica_automotiva'
          )
        )
    $sql$;

    execute $sql$
      create policy studio_attendance_photos_insert on storage.objects
        for insert to authenticated
        with check (
          bucket_id = 'studio-attendance-photos'
          and split_part(name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          and exists (
            select 1
            from public.organization_members m
            join public.organizations o on o.id = m.organization_id
            where m.organization_id = split_part(name, '/', 1)::uuid
              and m.user_id = (select auth.uid())
              and m.role in ('owner', 'member')
              and o.segment = 'estetica_automotiva'
          )
        )
    $sql$;

    execute $sql$
      create policy studio_attendance_photos_delete on storage.objects
        for delete to authenticated
        using (
          bucket_id = 'studio-attendance-photos'
          and split_part(name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          and exists (
            select 1
            from public.organization_members m
            join public.organizations o on o.id = m.organization_id
            where m.organization_id = split_part(name, '/', 1)::uuid
              and m.user_id = (select auth.uid())
              and m.role in ('owner', 'member')
              and o.segment = 'estetica_automotiva'
          )
        )
    $sql$;
  end if;
end $$;

create function public.update_attendance_checklist(
  org uuid,
  attendance uuid,
  expected_revision integer,
  damage_notes text default null,
  consent boolean default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := saints_private.agenda_writer(org);
  v_row public.organization_service_attendances;
  v_stamp timestamptz := clock_timestamp();
  v_damage_notes text;
  v_consent boolean;
  v_consent_at timestamptz;
begin
  perform actor;
  if attendance is null or expected_revision is null or expected_revision < 1 then
    raise sqlstate '23514';
  end if;

  if damage_notes is null and consent is null then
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

  v_damage_notes := case
    when damage_notes is null then v_row.pre_existing_damage_notes
    else btrim(damage_notes)
  end;
  if char_length(v_damage_notes) > 1200 then
    raise sqlstate '23514';
  end if;

  v_consent := coalesce(consent, v_row.promo_consent);
  v_consent_at := case
    when consent is null then v_row.promo_consent_at
    when consent = true then coalesce(v_row.promo_consent_at, v_stamp)
    else null
  end;

  update public.organization_service_attendances a
  set pre_existing_damage_notes = v_damage_notes,
      promo_consent = v_consent,
      promo_consent_at = v_consent_at,
      revision = v_row.revision + 1,
      updated_at = v_stamp
  where a.organization_id = org and a.id = v_row.id;

  return jsonb_build_object(
    'id', v_row.id,
    'revision', v_row.revision + 1,
    'pre_existing_damage_notes', v_damage_notes,
    'promo_consent', v_consent,
    'promo_consent_at', v_consent_at
  );
end;
$$;

create function public.add_service_attendance_photo(
  org uuid,
  attendance uuid,
  phase text,
  storage_path text,
  file_name text,
  mime_type text,
  size_bytes integer
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := saints_private.agenda_writer(org);
  v_att public.organization_service_attendances;
  v_count integer;
  v_clean_name text := btrim(coalesce(file_name, ''));
  v_expected_prefix text;
  v_id uuid;
begin
  if attendance is null or phase is null or phase not in ('entrada', 'entrega') then
    raise sqlstate '23514';
  end if;

  if mime_type is null or mime_type not in ('image/jpeg', 'image/png', 'image/webp') then
    raise sqlstate '23514';
  end if;

  if size_bytes is null or size_bytes < 1 or size_bytes > 5242880 then
    raise sqlstate '23514';
  end if;

  if v_clean_name = '' or char_length(v_clean_name) > 180 then
    raise sqlstate '23514';
  end if;

  v_expected_prefix := org::text || '/' || attendance::text || '/' || phase || '/';
  if storage_path is null or left(storage_path, char_length(v_expected_prefix)) <> v_expected_prefix then
    raise sqlstate '23514';
  end if;

  select * into v_att
  from public.organization_service_attendances a
  where a.organization_id = org and a.id = attendance
  for update;
  if not found then
    raise sqlstate 'P0002';
  end if;

  select count(*) into v_count
  from public.organization_service_attendance_photos p
  where p.organization_id = org
    and p.attendance_id = attendance
    and p.phase = add_service_attendance_photo.phase;

  if v_count >= 6 then
    raise sqlstate 'P0422';
  end if;

  insert into public.organization_service_attendance_photos (
    organization_id, attendance_id, phase, storage_path, file_name, mime_type, size_bytes, created_by
  ) values (
    org, attendance, phase, storage_path, v_clean_name, mime_type, size_bytes, actor
  )
  returning id into v_id;

  return v_id;
end;
$$;

create function public.delete_service_attendance_photo(
  org uuid,
  attendance uuid,
  photo_id uuid
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := saints_private.agenda_writer(org);
  v_path text;
begin
  perform actor;
  if attendance is null or photo_id is null then
    raise sqlstate '23514';
  end if;

  perform 1
  from public.organization_service_attendances a
  where a.organization_id = org and a.id = attendance
  for update;
  if not found then
    raise sqlstate 'P0002';
  end if;

  delete from public.organization_service_attendance_photos p
  where p.organization_id = org
    and p.attendance_id = attendance
    and p.id = photo_id
  returning p.storage_path into v_path;

  if not found then
    raise sqlstate 'P0002';
  end if;

  return v_path;
end;
$$;

revoke all on function public.update_attendance_checklist(uuid, uuid, integer, text, boolean)
  from public, anon, authenticated;
grant execute on function public.update_attendance_checklist(uuid, uuid, integer, text, boolean)
  to authenticated;

revoke all on function public.add_service_attendance_photo(uuid, uuid, text, text, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.add_service_attendance_photo(uuid, uuid, text, text, text, text, integer)
  to authenticated;

revoke all on function public.delete_service_attendance_photo(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.delete_service_attendance_photo(uuid, uuid, uuid)
  to authenticated;
