alter table public.organizations add column time_zone text not null default 'America/Sao_Paulo';
grant select (time_zone) on public.organizations to authenticated;

alter table public.crm_configurations add unique (organization_id, id);

create table public.crm_opportunities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  crm_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 90),
  contact text not null check (char_length(btrim(contact)) between 1 and 90),
  stage text not null check (char_length(btrim(stage)) between 1 and 40),
  next_contact date check (next_contact between date '1900-01-01' and date '9999-12-31'),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, crm_id) references public.crm_configurations(organization_id, id) on delete cascade
);
create index crm_opportunities_follow_up_idx on public.crm_opportunities(organization_id, next_contact, id);
create index crm_opportunities_model_idx on public.crm_opportunities(organization_id, crm_id, updated_at desc, id);
alter table public.crm_opportunities enable row level security;
revoke all on public.crm_opportunities from public, anon, authenticated;
grant select on public.crm_opportunities to authenticated;
grant insert (organization_id, crm_id, title, contact, stage, next_contact) on public.crm_opportunities to authenticated;
grant update (title, contact, stage, next_contact) on public.crm_opportunities to authenticated;

create policy "Read organization opportunities" on public.crm_opportunities for select to authenticated using (exists (
  select 1 from public.organization_members m where m.organization_id = crm_opportunities.organization_id
  and m.user_id = (select auth.uid())
));
create policy "Create organization opportunities" on public.crm_opportunities for insert to authenticated with check (exists (
  select 1 from public.organization_members m where m.organization_id = crm_opportunities.organization_id
  and m.user_id = (select auth.uid()) and m.role in ('owner','admin','member')
));
create policy "Update organization opportunities" on public.crm_opportunities for update to authenticated using (exists (
  select 1 from public.organization_members m where m.organization_id = crm_opportunities.organization_id
  and m.user_id = (select auth.uid()) and m.role in ('owner','admin','member')
)) with check (exists (
  select 1 from public.organization_members m where m.organization_id = crm_opportunities.organization_id
  and m.user_id = (select auth.uid()) and m.role in ('owner','admin','member')
));

create function saints_private.check_opportunity_stage() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1 from public.crm_configurations crm
    where crm.organization_id = new.organization_id and crm.id = new.crm_id
    and (crm.configuration->'stages') ? new.stage
  ) then
    raise exception 'Invalid CRM stage' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function saints_private.check_opportunity_stage() from public, anon, authenticated;
create trigger opportunity_stage before insert or update of stage on public.crm_opportunities
  for each row execute function saints_private.check_opportunity_stage();
create trigger opportunity_revision before update on public.crm_opportunities
  for each row execute function saints_private.bump_crm_revision();
