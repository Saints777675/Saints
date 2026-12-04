create table public.workspace_preferences (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  preferences jsonb not null check (jsonb_typeof(preferences) = 'object' and octet_length(preferences::text) <= 4096),
  revision integer not null default 1 check (revision > 0),
  primary key (organization_id, user_id)
);

alter table public.workspace_preferences enable row level security;
revoke all on public.workspace_preferences from public, anon, authenticated;
grant select, insert (organization_id, preferences), update (preferences, revision) on public.workspace_preferences to authenticated;
create policy "Manage own workspace preferences" on public.workspace_preferences for all to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.organization_members m where m.organization_id = workspace_preferences.organization_id
      and m.user_id = (select auth.uid())
  )) with check (user_id = (select auth.uid()) and exists (
    select 1 from public.organization_members m where m.organization_id = workspace_preferences.organization_id
      and m.user_id = (select auth.uid())
  ));

create table public.workspace_notifications (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null references public.crm_follow_up_events(id) on delete cascade,
  created_at timestamptz not null,
  read_at timestamptz,
  primary key (organization_id, user_id, event_id)
);

create index workspace_notifications_timeline_idx on public.workspace_notifications
  (organization_id, user_id, created_at desc, event_id desc);
create index workspace_notifications_unread_idx on public.workspace_notifications
  (organization_id, user_id) where read_at is null;
alter table public.workspace_notifications enable row level security;
revoke all on public.workspace_notifications from public, anon, authenticated;
grant select, update (read_at) on public.workspace_notifications to authenticated;
create policy "Read own notifications" on public.workspace_notifications for select to authenticated using (
  user_id = (select auth.uid()) and exists (
    select 1 from public.organization_members m where m.organization_id = workspace_notifications.organization_id
      and m.user_id = (select auth.uid())
  )
);
create policy "Update own notifications" on public.workspace_notifications for update to authenticated using (
  user_id = (select auth.uid()) and exists (
    select 1 from public.organization_members m where m.organization_id = workspace_notifications.organization_id
      and m.user_id = (select auth.uid())
  )
) with check (user_id = (select auth.uid()) and exists (
  select 1 from public.organization_members m where m.organization_id = workspace_notifications.organization_id
    and m.user_id = (select auth.uid())
));

-- The CRM workflow already authorizes and deduplicates event inserts in the same transaction.
create function saints_private.notify_workspace_follow_up() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.actor_id is not null then
    insert into public.workspace_notifications (organization_id, user_id, event_id, created_at)
    values (new.organization_id, new.actor_id, new.id, new.occurred_at)
    on conflict (organization_id, user_id, event_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function saints_private.notify_workspace_follow_up() from public, anon, authenticated;
create trigger workspace_notify_follow_up after insert on public.crm_follow_up_events
  for each row execute function saints_private.notify_workspace_follow_up();

alter table public.crm_opportunities add column creation_request uuid;
create unique index crm_opportunities_create_once_idx on public.crm_opportunities
  (organization_id, crm_id, creation_request) where creation_request is not null;
grant insert (creation_request) on public.crm_opportunities to authenticated;

create function public.workspace_search(org uuid, term text, search_kind text, page_offset integer)
returns table (kind text, resource_id uuid, model_id uuid, title text)
language sql stable security invoker set search_path = '' as $$
  with needle as (
    select translate(lower(trim(term)), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') as text
    where char_length(trim(term)) between 2 and 80 and page_offset between 0 and 500
      and search_kind in ('all', 'budget', 'contact', 'model', 'offer')
  ), records as (
    select 'budget'::text as kind, o.id as resource_id, o.crm_id as model_id, o.title
    from public.crm_opportunities o where o.organization_id = org and search_kind in ('all','budget')
    union all
    select 'contact', o.id, o.crm_id, o.contact
    from public.crm_opportunities o where o.organization_id = org and search_kind in ('all','contact')
    union all
    select 'model', m.id, m.id, m.name
    from public.crm_configurations m where m.organization_id = org and search_kind in ('all','model')
    union all
    select 'offer', f.opportunity_id, f.crm_id, f.title
    from public.crm_offers f where f.organization_id = org and search_kind in ('all','offer')
  ), normalized as (
    select r.*, translate(lower(r.title), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') as lookup
    from records r
  )
  select r.kind, r.resource_id, r.model_id, r.title
  from normalized r cross join needle n
  where strpos(r.lookup, n.text) > 0
  order by (r.lookup = n.text) desc, (strpos(r.lookup, n.text) = 1) desc,
    r.lookup, r.kind, r.resource_id
  limit 13 offset greatest(0, least(page_offset, 500));
$$;
revoke all on function public.workspace_search(uuid,text,text,integer) from public, anon, authenticated;
grant execute on function public.workspace_search(uuid,text,text,integer) to authenticated;
