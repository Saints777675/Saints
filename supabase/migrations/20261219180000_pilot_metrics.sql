create table saints_private.pilot_baselines (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  routine text not null check (char_length(routine)<=4000),
  figures text not null check (char_length(figures)<=2000),
  updated_at timestamptz not null default now()
);
create table saints_private.pilot_activity (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  occurred_at timestamptz not null default clock_timestamp()
);
create index pilot_activity_period on saints_private.pilot_activity(organization_id,occurred_at);
alter table saints_private.pilot_baselines enable row level security;
alter table saints_private.pilot_activity enable row level security;
revoke all on saints_private.pilot_baselines,saints_private.pilot_activity from public,anon,authenticated;

create function saints_private.record_pilot_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if not public.is_saints_operator() and exists (
    select from public.organization_members m join public.organizations o on o.id=m.organization_id
    where m.organization_id=new.organization_id and m.user_id=actor and m.role in ('owner','member')
      and o.segment='estetica_automotiva'
  ) then
    insert into saints_private.pilot_activity(organization_id,actor_id) values(new.organization_id,actor);
  end if;
  return new;
end;
$$;
revoke all on function saints_private.record_pilot_activity() from public,anon,authenticated;
create trigger pilot_quote_sent after update of quote_sent_at on public.commercial_documents
  for each row when (old.quote_sent_at is distinct from new.quote_sent_at) execute function saints_private.record_pilot_activity();
create trigger pilot_attendance after insert or update on public.organization_service_attendances
  for each row execute function saints_private.record_pilot_activity();
create trigger pilot_return after update on public.organization_maintenance_returns
  for each row execute function saints_private.record_pilot_activity();
create trigger pilot_contact after insert or update on public.commercial_contacts
  for each row execute function saints_private.record_pilot_activity();
create trigger pilot_asset after insert on public.customer_assets
  for each row execute function saints_private.record_pilot_activity();

create function public.save_pilot_baseline(p_org uuid,p_routine text,p_figures text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_saints_operator() then raise sqlstate '42501'; end if;
  if not exists(select from public.organizations where id=p_org and segment='estetica_automotiva') then raise sqlstate 'P0002'; end if;
  insert into saints_private.pilot_baselines values(p_org,p_routine,p_figures,clock_timestamp())
  on conflict(organization_id) do update set routine=excluded.routine,figures=excluded.figures,updated_at=excluded.updated_at;
end;
$$;

create function public.read_pilot_metrics(p_days integer,p_org uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if not public.is_saints_operator() then raise sqlstate '42501'; end if;
  if p_days is null or p_days not in (7,30) then raise sqlstate '22023'; end if;
  with studios as (
    select o.id,o.name,o.time_zone,((statement_timestamp() at time zone o.time_zone)::date+1-p_days)::timestamp at time zone o.time_zone as since
    from public.organizations o where o.segment='estetica_automotiva' and (p_org is null or o.id=p_org)
  )
  select coalesce(jsonb_agg(to_jsonb(rows) order by rows.name,rows.id),'[]'::jsonb) into result from (
    select s.id,s.name,coalesce(b.routine,'') as routine,coalesce(b.figures,'') as figures,q.sent,q.responded,q.decision_minutes,
      a.reservations,a.elapsed,a.absences,
      case when a.elapsed>0 then round(a.absences*100.0/a.elapsed,2) end as absence_rate,
      (select count(*) from public.organization_maintenance_returns r where r.organization_id=s.id
        and r.generated_reservation and r.completed_at between s.since and statement_timestamp()) as return_bookings,
      u.active_days,u.active_users
    from studios s left join saints_private.pilot_baselines b on b.organization_id=s.id
    cross join lateral (
      select count(*) filter(where d.quote_sent_at between s.since and statement_timestamp()) as sent,
        count(*) filter(where d.quote_decided_at between s.since and statement_timestamp()) as responded,
        round(avg(extract(epoch from d.quote_decided_at-d.quote_sent_at)/60)
          filter(where d.quote_decided_at between s.since and statement_timestamp()),2) as decision_minutes
      from public.commercial_documents d where d.organization_id=s.id and d.quote_asset_id is not null
    ) q
    cross join lateral (
      select count(*) filter(where r.created_at between s.since and statement_timestamp() and r.rescheduled_from_id is null) as reservations,
        count(*) filter(where r.starts_at between s.since and statement_timestamp() and r.status not in ('cancelled','rescheduled')) as elapsed,
        count(*) filter(where r.starts_at between s.since and statement_timestamp() and r.status='no_show') as absences
      from public.organization_resource_reservations r where r.organization_id=s.id and r.kind='reservation'
    ) a
    cross join lateral (
      select count(distinct (events.stamp at time zone s.time_zone)::date) as active_days,count(distinct events.actor) as active_users
      from (
        select p.actor_id as actor,p.occurred_at as stamp from saints_private.pilot_activity p where p.organization_id=s.id
        union all select e.actor_id,e.created_at from public.organization_resource_reservation_events e where e.organization_id=s.id
        union all select v.actor_id,v.created_at from public.commercial_document_versions v
          join public.commercial_documents d on d.organization_id=v.organization_id and d.id=v.document_id
          where v.organization_id=s.id and d.quote_asset_id is not null
      ) events where events.actor is not null and events.stamp between s.since and statement_timestamp()
        and not exists(select from saints_private.saints_operators op where op.user_id=events.actor)
    ) u
  ) rows;
  return result;
end;
$$;
revoke all on function public.read_pilot_metrics(integer,uuid),public.save_pilot_baseline(uuid,text,text) from public,anon,authenticated;
grant execute on function public.read_pilot_metrics(integer,uuid),public.save_pilot_baseline(uuid,text,text) to authenticated;
