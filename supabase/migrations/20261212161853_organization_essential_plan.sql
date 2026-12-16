alter table public.organizations add column plan text not null default 'essential'
  check (plan in ('essential', 'pro'));
grant select (plan) on public.organizations to authenticated;

create table public.organization_business_profiles (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  business_name text not null check (char_length(btrim(business_name)) between 2 and 100),
  hours text not null default '' check (char_length(hours) <= 300),
  services text not null default '' check (char_length(services) <= 2000),
  payment text not null default '' check (char_length(payment) <= 500)
);

alter table public.organization_business_profiles enable row level security;
revoke all on public.organization_business_profiles from public, anon, authenticated;
grant select on public.organization_business_profiles to authenticated;
grant insert (organization_id, business_name, hours, services, payment),
  update (business_name, hours, services, payment) on public.organization_business_profiles to authenticated;

create policy "Members read their business profile" on public.organization_business_profiles
  for select to authenticated using (exists (
    select 1 from public.organization_members m where m.organization_id = organization_business_profiles.organization_id
      and m.user_id = (select auth.uid())
  ));
create policy "Owners and admins insert their business profile" on public.organization_business_profiles
  for insert to authenticated with check (exists (
    select 1 from public.organization_members m where m.organization_id = organization_business_profiles.organization_id
      and m.user_id = (select auth.uid()) and m.role in ('owner', 'admin')
  ));
create policy "Owners and admins edit their business profile" on public.organization_business_profiles
  for update to authenticated using (exists (
    select 1 from public.organization_members m where m.organization_id = organization_business_profiles.organization_id
      and m.user_id = (select auth.uid()) and m.role in ('owner', 'admin')
  )) with check (exists (
    select 1 from public.organization_members m where m.organization_id = organization_business_profiles.organization_id
      and m.user_id = (select auth.uid()) and m.role in ('owner', 'admin')
  ));
