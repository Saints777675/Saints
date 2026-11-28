alter table public.crm_opportunities
  add column outcome text not null default 'open' check (outcome in ('open','won','lost')),
  add unique (organization_id, crm_id, id);

create table public.crm_follow_up_events (
  id uuid primary key,
  organization_id uuid not null,
  crm_id uuid not null,
  opportunity_id uuid not null,
  actor_id uuid default auth.uid() references auth.users(id) on delete set null,
  actor_name text,
  kind text not null check (kind in ('complete','reschedule','won','lost','reopen')),
  note text not null check (char_length(note) <= 500),
  next_contact date,
  occurred_at timestamptz not null default now(),
  foreign key (organization_id, crm_id, opportunity_id)
    references public.crm_opportunities(organization_id, crm_id, id) on delete cascade
);
create index crm_follow_up_events_model_idx on public.crm_follow_up_events(organization_id, crm_id, occurred_at desc);
alter table public.crm_follow_up_events enable row level security;
revoke all on public.crm_follow_up_events from public, anon, authenticated;
grant select on public.crm_follow_up_events to authenticated;
create policy "Read organization follow-ups" on public.crm_follow_up_events for select to authenticated using (exists (
  select 1 from public.organization_members m
  where m.organization_id = crm_follow_up_events.organization_id and m.user_id = (select auth.uid())
));

create function saints_private.record_crm_follow_up(
  org uuid, model uuid, opportunity uuid, request_id uuid, expected_revision integer,
  event_kind text, next_date date, event_note text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  current_row public.crm_opportunities%rowtype;
  prior public.crm_follow_up_events%rowtype;
  actor uuid := auth.uid();
begin
  if actor is null or not exists (
    select 1 from public.organization_members m
    where m.organization_id = org and m.user_id = actor and m.role in ('owner','admin','member')
  ) then
    raise exception 'Workspace write required' using errcode = '42501';
  end if;

  if request_id is null or expected_revision is null or event_note is null or char_length(event_note)>500
    or event_kind is null or event_kind not in ('complete','reschedule','won','lost','reopen')
    or (event_kind='reschedule' and next_date is null)
    or (event_kind in ('won','lost','reopen') and next_date is not null)
    or (next_date is not null and next_date not between date '1900-01-01' and date '9999-12-31') then
    raise exception 'Invalid follow-up' using errcode = '23514';
  end if;

  select * into current_row from public.crm_opportunities
    where organization_id=org and crm_id=model and id=opportunity for update;
  if not found then
    raise exception 'Opportunity not found' using errcode = 'P0002';
  end if;
  select * into prior from public.crm_follow_up_events where id=request_id;
  if found then
    if prior.organization_id=org and prior.crm_id=model and prior.opportunity_id=opportunity
      and prior.actor_id=actor and prior.kind=event_kind and prior.note=event_note
      and prior.next_contact is not distinct from next_date then
      return;
    end if;
    raise exception 'Request already recorded' using errcode = '23505';
  end if;
  if current_row.revision<>expected_revision
    or (event_kind='reopen' and current_row.outcome='open')
    or (event_kind<>'reopen' and current_row.outcome<>'open') then
    raise exception 'Opportunity changed' using errcode = '40001';
  end if;

  update public.crm_opportunities set
    outcome=case when event_kind in ('won','lost') then event_kind else 'open' end,
    next_contact=next_date
    where organization_id=org and crm_id=model and id=opportunity;
  insert into public.crm_follow_up_events (id,organization_id,crm_id,opportunity_id,actor_id,actor_name,kind,note,next_contact)
    values (request_id,org,model,opportunity,actor,
      (select display_name from public.personal_workspaces where owner_id=actor),
      event_kind,event_note,next_date);
end;
$$;
revoke all on function saints_private.record_crm_follow_up(uuid,uuid,uuid,uuid,integer,text,date,text) from public, anon, authenticated;
grant usage on schema saints_private to authenticated;
grant execute on function saints_private.record_crm_follow_up(uuid,uuid,uuid,uuid,integer,text,date,text) to authenticated;

create function public.record_crm_follow_up(
  org uuid, model uuid, opportunity uuid, request_id uuid, expected_revision integer,
  event_kind text, next_date date, event_note text
) returns void
language sql security invoker set search_path = '' as $$
  select saints_private.record_crm_follow_up(org,model,opportunity,request_id,expected_revision,event_kind,next_date,event_note);
$$;
revoke all on function public.record_crm_follow_up(uuid,uuid,uuid,uuid,integer,text,date,text) from public, anon, authenticated;
grant execute on function public.record_crm_follow_up(uuid,uuid,uuid,uuid,integer,text,date,text) to authenticated;

create table public.crm_offers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  crm_id uuid not null,
  opportunity_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  scope text not null check (char_length(btrim(scope)) between 1 and 1500),
  items text not null check (char_length(btrim(items)) between 1 and 1500),
  amount_cents integer not null check (amount_cents between 0 and 999999999),
  expires_on date not null check (expires_on between date '1900-01-01' and date '9999-12-31'),
  terms text not null check (char_length(btrim(terms)) between 1 and 1000),
  created_at timestamptz not null default now(),
  foreign key (organization_id, crm_id, opportunity_id)
    references public.crm_opportunities(organization_id, crm_id, id) on delete cascade,
  unique (organization_id, crm_id, opportunity_id)
);
alter table public.crm_offers enable row level security;
revoke all on public.crm_offers from public, anon, authenticated;
grant select on public.crm_offers to authenticated;
grant insert (organization_id,crm_id,opportunity_id,title,scope,items,amount_cents,expires_on,terms) on public.crm_offers to authenticated;
grant update (title,scope,items,amount_cents,expires_on,terms) on public.crm_offers to authenticated;

create policy "Read organization offers" on public.crm_offers for select to authenticated using (exists (
  select 1 from public.organization_members m
  where m.organization_id = crm_offers.organization_id and m.user_id = (select auth.uid())
));
create policy "Create organization offers" on public.crm_offers for insert to authenticated with check (exists (
  select 1 from public.organization_members m where m.organization_id=crm_offers.organization_id
  and m.user_id=(select auth.uid()) and m.role in ('owner','admin','member')
));
create policy "Update organization offers" on public.crm_offers for update to authenticated using (exists (
  select 1 from public.organization_members m where m.organization_id=crm_offers.organization_id
  and m.user_id=(select auth.uid()) and m.role in ('owner','admin','member')
)) with check (exists (
  select 1 from public.organization_members m where m.organization_id=crm_offers.organization_id
  and m.user_id=(select auth.uid()) and m.role in ('owner','admin','member')
));
