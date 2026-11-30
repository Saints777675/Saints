create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id uuid not null default auth.uid(),
  turn_id uuid not null,
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) between 1 and 32000),
  created_at timestamptz not null default now(),
  foreign key (conversation_id, user_id) references public.ai_conversations(id, user_id) on delete cascade,
  unique (conversation_id, turn_id, role)
);

create table public.ai_preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  history_enabled boolean not null default false,
  memory_enabled boolean not null default false,
  check (history_enabled or not memory_enabled)
);

create index ai_conversations_recent on public.ai_conversations(user_id, updated_at desc, id);
create index ai_messages_recent on public.ai_messages(conversation_id, created_at desc, role, id desc);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_preferences enable row level security;

revoke all on public.ai_conversations, public.ai_messages, public.ai_preferences from public, anon, authenticated;
grant select, delete on public.ai_conversations to authenticated;
grant insert (title), update (title, updated_at) on public.ai_conversations to authenticated;
grant select on public.ai_messages to authenticated;
grant insert (conversation_id, turn_id, role, content) on public.ai_messages to authenticated;
grant select on public.ai_preferences to authenticated;
grant insert (history_enabled, memory_enabled), update (history_enabled, memory_enabled)
  on public.ai_preferences to authenticated;

create policy "Read own conversations" on public.ai_conversations for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Create own conversations" on public.ai_conversations for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.ai_preferences prefs where prefs.user_id = (select auth.uid()) and prefs.history_enabled
  ));
create policy "Edit own conversations" on public.ai_conversations for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Delete own conversations" on public.ai_conversations for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Read own messages" on public.ai_messages for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Append to own conversations" on public.ai_messages for insert to authenticated
  with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.ai_preferences prefs where prefs.user_id = (select auth.uid()) and prefs.history_enabled
    ) and exists (
      select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );

create policy "Read own AI preferences" on public.ai_preferences for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Create own AI preferences" on public.ai_preferences for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Edit own AI preferences" on public.ai_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function saints_private.touch_ai_conversation() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  update public.ai_conversations set updated_at = now()
    where id = new.conversation_id and user_id = new.user_id;
  return new;
end;
$$;
revoke all on function saints_private.touch_ai_conversation() from public, anon, authenticated;
create trigger ai_message_touch after insert on public.ai_messages
  for each row execute function saints_private.touch_ai_conversation();

create table saints_private.ai_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);
alter table saints_private.ai_rate_limits enable row level security;
revoke all on saints_private.ai_rate_limits from public, anon, authenticated;
create index ai_rate_limits_recent on saints_private.ai_rate_limits(user_id, created_at);

-- The private writer only reserves quota for auth.uid(). No caller can set timestamps or model metrics.
create function saints_private.reserve_ai_request(request_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  moment timestamptz;
  minute_requests integer;
  day_requests integer;
begin
  if actor is null then raise insufficient_privilege; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('saints.ai:' || actor::text, 0));
  moment := clock_timestamp();
  delete from saints_private.ai_rate_limits limits
    where limits.user_id = actor and limits.created_at <= moment - interval '24 hours';
  if exists (select 1 from saints_private.ai_rate_limits limits
    where limits.user_id = actor and limits.request_id = reserve_ai_request.request_id) then
    return 'duplicate';
  end if;
  select count(*) filter (where limits.created_at > moment - interval '1 minute'), count(*)
    into minute_requests, day_requests from saints_private.ai_rate_limits limits where limits.user_id = actor;
  if minute_requests >= 5 or day_requests >= 30 then return 'limited'; end if;
  insert into saints_private.ai_rate_limits (user_id, request_id, created_at) values (actor, request_id, moment);
  return 'accepted';
end;
$$;
revoke all on function saints_private.reserve_ai_request(uuid) from public, anon, authenticated;
grant execute on function saints_private.reserve_ai_request(uuid) to authenticated;

create function public.reserve_ai_request(request_id uuid) returns text
language sql security invoker set search_path = '' as $$
  select saints_private.reserve_ai_request(request_id);
$$;
revoke all on function public.reserve_ai_request(uuid) from public, anon, authenticated;
grant execute on function public.reserve_ai_request(uuid) to authenticated;
