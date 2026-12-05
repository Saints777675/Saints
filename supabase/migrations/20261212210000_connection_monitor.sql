create table public.connection_channel_states (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  status text not null check (status in ('connected', 'disconnected', 'unknown')),
  checked_at timestamptz not null check (isfinite(checked_at)),
  simulated boolean not null,
  disconnected_since timestamptz check (
    disconnected_since is null or (status = 'disconnected' and disconnected_since <= checked_at)
  )
);

alter table public.connection_channel_states enable row level security;
revoke all on public.connection_channel_states from public, anon, authenticated, service_role;
grant select (organization_id, status, checked_at, simulated) on public.connection_channel_states to authenticated;

create policy "Members read their WhatsApp channel state" on public.connection_channel_states
  for select to authenticated using (exists (
    select 1 from public.organization_members as member
    where member.organization_id = connection_channel_states.organization_id
      and member.user_id = (select auth.uid())
  ));

create table saints_private.connection_incidents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  simulated boolean not null,
  detected_at timestamptz not null,
  alert_claimed_at timestamptz,
  alert_result text check (alert_result in ('sent', 'failed', 'unknown')),
  recovered_at timestamptz,
  recovery_duration_seconds numeric generated always as (
    extract(epoch from recovered_at - detected_at)
  ) stored,
  check (alert_result is null or alert_claimed_at is not null),
  check (alert_claimed_at is null or alert_claimed_at >= detected_at),
  check (recovered_at is null or recovered_at >= detected_at)
);

alter table saints_private.connection_incidents enable row level security;
revoke all on saints_private.connection_incidents from public, anon, authenticated, service_role;
create unique index connection_incidents_one_open
  on saints_private.connection_incidents (organization_id, simulated) where recovered_at is null;

create function public.record_whatsapp_check(
  p_organization_id uuid, p_status text, p_checked_at timestamptz, p_simulated boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.connection_channel_states%rowtype;
  incident uuid;
  continuous_since timestamptz;
  claimed boolean := false;
begin
  if p_status is null or p_status not in ('connected', 'disconnected', 'unknown')
    or p_checked_at is null or not isfinite(p_checked_at) or p_simulated is null then
    raise exception 'Invalid channel observation' using errcode = '22023';
  end if;

  -- The state row is the lock for checks and recovery within this organization.
  insert into public.connection_channel_states (organization_id, status, checked_at, simulated)
  values (p_organization_id, p_status, p_checked_at, p_simulated)
  on conflict (organization_id) do nothing;

  if not found then
    select * into strict previous from public.connection_channel_states as state
    where state.organization_id = p_organization_id for update;
    if p_checked_at <= previous.checked_at then
      return jsonb_build_object('incident_id', null, 'alert_claimed', false, 'probe_required', false);
    end if;
  end if;

  if p_status = 'disconnected' then
    continuous_since := p_checked_at;
    if previous.status = 'disconnected' and previous.simulated = p_simulated
      and p_checked_at <= previous.checked_at + interval '2 minutes' then
      continuous_since := coalesce(previous.disconnected_since, p_checked_at);
    end if;
  end if;

  update public.connection_channel_states as state
  set status = p_status, checked_at = p_checked_at, simulated = p_simulated,
    disconnected_since = continuous_since
  where state.organization_id = p_organization_id;

  select existing.id into incident from saints_private.connection_incidents as existing
  where existing.organization_id = p_organization_id and existing.simulated = p_simulated
    and existing.recovered_at is null;

  if p_status = 'disconnected' and incident is null then
    insert into saints_private.connection_incidents (organization_id, simulated, detected_at)
    values (p_organization_id, p_simulated, p_checked_at) returning id into incident;
  end if;

  if p_checked_at >= continuous_since + interval '10 minutes' then
    -- Claim before invoking transport. A crash or indeterminate result cannot duplicate delivery.
    update saints_private.connection_incidents as current_incident
    set alert_claimed_at = p_checked_at
    where current_incident.organization_id = p_organization_id and current_incident.id = incident
      and current_incident.alert_claimed_at is null;
    claimed := found;
  end if;

  return jsonb_build_object(
    'incident_id', incident,
    'alert_claimed', claimed,
    'probe_required', p_status = 'connected' and incident is not null
  );
end;
$$;

create function public.record_whatsapp_alert_result(
  p_organization_id uuid, p_incident_id uuid, p_result text
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_result is null or p_result not in ('sent', 'failed', 'unknown') then
    raise exception 'Invalid alert result' using errcode = '22023';
  end if;

  update saints_private.connection_incidents as incident set alert_result = p_result
  where incident.organization_id = p_organization_id and incident.id = p_incident_id
    and incident.alert_claimed_at is not null and incident.alert_result is null;
  return found;
end;
$$;

create function public.record_whatsapp_recovery(
  p_organization_id uuid, p_incident_id uuid, p_checked_at timestamptz
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  current_state public.connection_channel_states%rowtype;
begin
  select * into current_state from public.connection_channel_states as state
  where state.organization_id = p_organization_id for update;
  if not found or current_state.status <> 'connected' or current_state.checked_at is distinct from p_checked_at then
    return false;
  end if;

  update saints_private.connection_incidents as incident
  set recovered_at = greatest(clock_timestamp(), p_checked_at)
  where incident.organization_id = p_organization_id and incident.id = p_incident_id
    and incident.simulated = current_state.simulated and incident.recovered_at is null;
  return found;
end;
$$;

revoke all on function public.record_whatsapp_check(uuid, text, timestamptz, boolean),
  public.record_whatsapp_alert_result(uuid, uuid, text), public.record_whatsapp_recovery(uuid, uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function public.record_whatsapp_check(uuid, text, timestamptz, boolean),
  public.record_whatsapp_alert_result(uuid, uuid, text), public.record_whatsapp_recovery(uuid, uuid, timestamptz)
  to service_role;
