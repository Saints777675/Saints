create table saints_private.organization_ai_simulator_adoption (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  first_saved_at timestamptz not null,
  first_simulated_at timestamptz,
  check (first_simulated_at is null or first_simulated_at >= first_saved_at)
);

alter table saints_private.organization_ai_simulator_adoption enable row level security;
revoke all on saints_private.organization_ai_simulator_adoption from public, anon, authenticated, service_role;

create function saints_private.track_ai_simulator_profile_save()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if (old.business_name, old.hours, old.services, old.payment)
       is not distinct from (new.business_name, new.hours, new.services, new.payment) then
      return new;
    end if;
  end if;
  insert into saints_private.organization_ai_simulator_adoption (organization_id, first_saved_at)
    values (new.organization_id, clock_timestamp())
    on conflict (organization_id) do nothing;
  return new;
end;
$$;

revoke all on function saints_private.track_ai_simulator_profile_save()
  from public, anon, authenticated, service_role;
create trigger track_ai_simulator_profile_save
  after insert or update on public.organization_business_profiles
  for each row execute function saints_private.track_ai_simulator_profile_save();

create function public.record_ai_simulator_use(p_organization_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.organization_members as membership
    where membership.organization_id = p_organization_id
      and membership.user_id = (select auth.uid())
      and membership.role in ('owner', 'admin')
  ) then
    raise exception 'Invalid simulator organization' using errcode = '42501';
  end if;

  update saints_private.organization_ai_simulator_adoption
    set first_simulated_at = greatest(clock_timestamp(), first_saved_at)
    where organization_id = p_organization_id and first_simulated_at is null;
  return found;
end;
$$;

revoke all on function public.record_ai_simulator_use(uuid) from public, anon, authenticated, service_role;
grant execute on function public.record_ai_simulator_use(uuid) to authenticated;
