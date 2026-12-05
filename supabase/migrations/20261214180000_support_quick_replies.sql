alter table public.organization_business_profiles
  add column pix_key text not null default '' check (char_length(pix_key) <= 77),
  add column location text not null default '' check (char_length(location) <= 300),
  add column scheduling text not null default '' check (char_length(scheduling) <= 400);

grant insert (pix_key, location, scheduling), update (pix_key, location, scheduling)
  on public.organization_business_profiles to authenticated;

create table saints_private.support_quick_reply_uses (
  organization_id uuid not null,
  handoff_id uuid not null,
  shortcut text not null check (shortcut in ('pix','location','services','scheduling')),
  first_used_at timestamptz not null default clock_timestamp(),
  primary key (organization_id, handoff_id, shortcut),
  foreign key (organization_id, handoff_id) references public.support_handoffs(organization_id, id) on delete cascade
);

alter table saints_private.support_quick_reply_uses enable row level security;
revoke all on saints_private.support_quick_reply_uses from public, anon, authenticated, service_role;

create function public.record_support_quick_reply(
  p_org uuid, p_conversation_id uuid, p_expected_revision integer, p_shortcut text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  conversation public.support_threads%rowtype;
  episode uuid;
  saved_value text;
begin
  if p_shortcut is null or p_shortcut not in ('pix','location','services','scheduling') then
    raise exception 'Invalid support shortcut' using errcode = '22023';
  end if;
  perform saints_private.support_operator_role(p_org, actor);
  select * into conversation from public.support_threads
    where organization_id = p_org and id = p_conversation_id for update;
  if not found or conversation.state <> 'human' or conversation.assignee_id is distinct from actor
    or conversation.revision is distinct from p_expected_revision then
    return false;
  end if;

  select id into episode from public.support_handoffs
    where organization_id = p_org and conversation_id = p_conversation_id and claimed_at is not null and closed_at is null;
  if not found then return false; end if;
  select case p_shortcut
    when 'pix' then pix_key
    when 'location' then location
    when 'services' then services
    when 'scheduling' then scheduling
  end into saved_value from public.organization_business_profiles where organization_id = p_org;
  if saved_value is null or saved_value !~ '[^[:space:]]' then return false; end if;

  insert into saints_private.support_quick_reply_uses (organization_id, handoff_id, shortcut)
    values (p_org, episode, p_shortcut) on conflict do nothing;
  return true;
end;
$$;

revoke all on function public.record_support_quick_reply(uuid, uuid, integer, text)
  from public, anon, authenticated, service_role;
grant execute on function public.record_support_quick_reply(uuid, uuid, integer, text) to authenticated;
