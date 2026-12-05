create table public.support_threads (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  id uuid not null,
  label text not null default 'Atendimento simulado',
  state text not null default 'ai' check (state in ('ai','waiting_human','human')),
  assignee_id uuid,
  assignee_label text,
  revision integer not null default 1 check (revision >= 1),
  hot_lead boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (organization_id,id),
  foreign key (organization_id,assignee_id)
    references public.organization_members(organization_id,user_id) on delete set null (assignee_id),
  check ((state = 'human') = (assignee_id is not null)),
  check ((assignee_id is null) = (assignee_label is null))
);
create index support_threads_queue_idx on public.support_threads
  (organization_id,state,hot_lead desc,updated_at desc,id);

create table public.support_handoffs (
  organization_id uuid not null,
  id uuid not null default gen_random_uuid(),
  conversation_id uuid not null,
  reason text not null check (reason in ('purchase_intent','human_requested','out_of_scope','classification_unavailable')),
  queued_at timestamptz not null default clock_timestamp(),
  claimed_at timestamptz,
  closed_at timestamptz,
  alert_recipient_id uuid,
  alert_status text not null default 'pending'
    check (alert_status in ('pending','claimed','delivered','failed','unknown')),
  primary key (organization_id,id),
  foreign key (organization_id,conversation_id) references public.support_threads(organization_id,id) on delete cascade,
  foreign key (organization_id,alert_recipient_id)
    references public.organization_members(organization_id,user_id) on delete set null (alert_recipient_id),
  check (claimed_at is null or claimed_at >= queued_at),
  check (closed_at is null or (claimed_at is not null and closed_at >= claimed_at))
);
create unique index support_one_open_handoff_idx
  on public.support_handoffs (organization_id,conversation_id) where closed_at is null;
create index support_handoffs_history_idx on public.support_handoffs (organization_id,conversation_id,queued_at desc);

create table public.support_messages (
  organization_id uuid not null,
  id uuid not null default gen_random_uuid(),
  conversation_id uuid not null,
  role text not null check (role in ('customer','assistant','human')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp(),
  position_no bigint generated always as identity,
  event_id uuid,
  actor_id uuid references auth.users(id) on delete set null,
  handoff_id uuid,
  handled_at timestamptz,
  claim_token uuid,
  claim_expires_at timestamptz,
  primary key (organization_id,id),
  unique (organization_id,event_id),
  foreign key (organization_id,conversation_id) references public.support_threads(organization_id,id) on delete cascade,
  foreign key (organization_id,handoff_id) references public.support_handoffs(organization_id,id) on delete cascade,
  check ((role = 'assistant') = (event_id is null)),
  check ((claim_token is null) = (claim_expires_at is null)),
  check (claim_token is null or (role = 'customer' and handled_at is null))
);
create index support_messages_timeline_idx
  on public.support_messages (organization_id,conversation_id,created_at desc,id);
create index support_messages_eligible_idx on public.support_messages (organization_id,conversation_id,position_no)
  where role = 'customer' and handled_at is null;

alter table public.support_threads enable row level security;
alter table public.support_messages enable row level security;
alter table public.support_handoffs enable row level security;
revoke all on public.support_threads,public.support_messages,public.support_handoffs from public,anon,authenticated,service_role;
grant select (id,organization_id,label,state,assignee_id,assignee_label,revision,hot_lead,updated_at)
  on public.support_threads to authenticated;
grant select (id,organization_id,conversation_id,role,body,created_at) on public.support_messages to authenticated;
grant select (id,organization_id,conversation_id,reason,queued_at,claimed_at,closed_at,alert_recipient_id,alert_status)
  on public.support_handoffs to authenticated;

create policy "Members read their support threads" on public.support_threads for select to authenticated using (exists (
  select 1 from public.organization_members as m
  where m.organization_id = support_threads.organization_id and m.user_id = (select auth.uid())
));
create policy "Members read their support messages" on public.support_messages for select to authenticated using (exists (
  select 1 from public.organization_members as m
  where m.organization_id = support_messages.organization_id and m.user_id = (select auth.uid())
));
create policy "Members read their support handoffs" on public.support_handoffs for select to authenticated using (exists (
  select 1 from public.organization_members as m
  where m.organization_id = support_handoffs.organization_id and m.user_id = (select auth.uid())
));

create function public.support_latest_handoffs(p_org uuid,p_conversation_ids uuid[])
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_org is null or p_conversation_ids is null or cardinality(p_conversation_ids) > 26 then
    raise exception 'Invalid support conversations' using errcode = '22023';
  end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(latest) order by latest.conversation_id),'[]'::jsonb)
    from (
      select distinct on (conversation_id) id,conversation_id,reason,queued_at,claimed_at,closed_at,alert_status
      from public.support_handoffs
      where organization_id = p_org and conversation_id = any(p_conversation_ids)
      order by conversation_id,queued_at desc,id desc
    ) as latest
  );
end;
$$;
revoke all on function public.support_latest_handoffs(uuid,uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.support_latest_handoffs(uuid,uuid[]) to authenticated;

create function saints_private.support_assignee_removed()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Membership deletion must keep the conversation paused and available to the team again.
  if old.assignee_id is not null and new.assignee_id is null and new.state = 'human' then
    new.state := 'waiting_human';
    new.assignee_label := null;
    new.revision := old.revision + 1;
    new.updated_at := clock_timestamp();
  end if;
  return new;
end;
$$;
revoke all on function saints_private.support_assignee_removed() from public,anon,authenticated,service_role;
create trigger support_assignee_removed before update of assignee_id on public.support_threads
  for each row execute function saints_private.support_assignee_removed();

create function saints_private.support_operator_role(p_org uuid,p_actor uuid)
returns text language plpgsql set search_path = '' as $$
declare
  member_role text;
begin
  select m.role into member_role from public.organization_members as m
  where m.organization_id = p_org and m.user_id = p_actor and m.role in ('owner','admin','member')
  for share;
  if not found then
    raise exception 'Support operator required' using errcode = '42501';
  end if;
  return member_role;
end;
$$;
revoke all on function saints_private.support_operator_role(uuid,uuid) from public,anon,authenticated,service_role;

create function saints_private.support_open_handoff(p_org uuid,p_conversation_id uuid,p_reason text)
returns uuid language plpgsql set search_path = '' as $$
declare
  episode uuid;
  recipient uuid;
  occurred_at timestamptz := clock_timestamp();
begin
  -- Callers hold the thread lock before entering this transition.
  select m.user_id into recipient from public.organization_members as m
  where m.organization_id = p_org and m.role = 'owner';
  insert into public.support_handoffs (organization_id,conversation_id,reason,queued_at,alert_recipient_id,alert_status)
    values (p_org,p_conversation_id,p_reason,occurred_at,recipient,case when recipient is null then 'failed' else 'pending' end)
    returning id into episode;
  update public.support_threads
  set state = 'waiting_human',revision = revision + 1,updated_at = occurred_at
  where organization_id = p_org and id = p_conversation_id;
  update public.support_messages
  set handled_at = occurred_at,claim_token = null,claim_expires_at = null
  where organization_id = p_org and conversation_id = p_conversation_id
    and role = 'customer' and handled_at is null;
  return episode;
end;
$$;
revoke all on function saints_private.support_open_handoff(uuid,uuid,text) from public,anon,authenticated,service_role;

create function public.support_receive(
  p_org uuid,p_conversation_id uuid,p_event_id uuid,p_text text,p_reason text,p_hot boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  conversation uuid := coalesce(p_conversation_id,gen_random_uuid());
  thread public.support_threads%rowtype;
  existing public.support_messages%rowtype;
  message_id uuid;
  episode uuid;
  occurred_at timestamptz;
begin
  if p_org is null or p_event_id is null or p_text is null or char_length(btrim(p_text)) not between 1 and 2000
    or (p_reason is not null and p_reason not in ('purchase_intent','human_requested')) or p_hot is null then
    raise exception 'Invalid customer message' using errcode = '22023';
  end if;

  -- Serialize the same event before creating its thread, including a replay with no explicit conversation.
  perform pg_advisory_xact_lock(hashtextextended(p_org::text || ':' || p_event_id::text,0));
  select * into existing from public.support_messages where organization_id = p_org and event_id = p_event_id;
  if found then
    if existing.role <> 'customer' or existing.body <> btrim(p_text)
      or (p_conversation_id is not null and existing.conversation_id <> p_conversation_id) then
      raise exception 'Conflicting support event' using errcode = '22023';
    end if;
    return jsonb_build_object('duplicate',true,'episode_id',existing.handoff_id,'conversation_id',existing.conversation_id);
  end if;

  if p_conversation_id is null then
    insert into public.support_threads (organization_id,id) values (p_org,conversation);
  end if;
  select * into thread from public.support_threads
    where organization_id = p_org and id = conversation for update;
  if not found then
    raise exception 'Support conversation not found' using errcode = 'P0002';
  end if;
  occurred_at := clock_timestamp();
  update public.support_threads
    set hot_lead = hot_lead or p_hot or coalesce(p_reason = 'purchase_intent',false),updated_at = occurred_at
    where organization_id = p_org and id = conversation;
  if thread.state <> 'ai' then
    select id into episode from public.support_handoffs
    where organization_id = p_org and conversation_id = conversation and closed_at is null;
  end if;
  insert into public.support_messages (organization_id,conversation_id,role,body,event_id,created_at,handled_at,handoff_id)
    values (p_org,conversation,'customer',btrim(p_text),p_event_id,occurred_at,
      case when thread.state <> 'ai' then occurred_at else null end,episode)
    returning id into message_id;
  if thread.state = 'ai' and p_reason is not null then
    episode := saints_private.support_open_handoff(p_org,conversation,p_reason);
    update public.support_messages set handoff_id = episode where organization_id = p_org and id = message_id;
  end if;
  return jsonb_build_object('duplicate',false,'episode_id',episode,'conversation_id',conversation);
end;
$$;

create function public.support_claim_turn(p_org uuid,p_conversation_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  thread public.support_threads%rowtype;
  message public.support_messages%rowtype;
  token uuid;
  occurred_at timestamptz;
begin
  select * into thread from public.support_threads
  where organization_id = p_org and id = p_conversation_id for update;
  if not found or thread.state <> 'ai' then return null; end if;

  select * into message from public.support_messages
  where organization_id = p_org and conversation_id = p_conversation_id
    and role = 'customer' and handled_at is null
  order by position_no limit 1;
  occurred_at := clock_timestamp();
  if not found or message.claim_expires_at > occurred_at then return null; end if;

  token := gen_random_uuid();
  update public.support_messages set claim_token = token,claim_expires_at = occurred_at + interval '90 seconds'
    where organization_id = p_org and id = message.id;
  return jsonb_build_object('message_id',message.id,'body',message.body,'revision',thread.revision,'claim_token',token);
end;
$$;

create function public.support_finish_turn(
  p_org uuid,p_conversation_id uuid,p_message_id uuid,p_claim_token uuid,p_revision integer,p_answer text,p_reason text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  thread public.support_threads%rowtype;
  episode uuid;
  occurred_at timestamptz;
  unapplied jsonb := jsonb_build_object('applied',false,'episode_id',null);
begin
  if p_reason is not null and p_reason not in ('out_of_scope','classification_unavailable') then
    raise exception 'Invalid support disposition' using errcode = '22023';
  end if;
  if p_reason is null and (p_answer is null or char_length(btrim(p_answer)) not between 1 and 2000) then
    raise exception 'Invalid assistant response' using errcode = '22023';
  end if;

  select * into thread from public.support_threads
  where organization_id = p_org and id = p_conversation_id for update;
  if not found or thread.state <> 'ai' or thread.revision is distinct from p_revision then
    return unapplied;
  end if;
  occurred_at := clock_timestamp();
  update public.support_messages
    set handled_at = occurred_at,claim_token = null,claim_expires_at = null
    where organization_id = p_org and conversation_id = p_conversation_id and id = p_message_id
      and role = 'customer' and handled_at is null and claim_token = p_claim_token and claim_expires_at > occurred_at;
  if not found then return unapplied; end if;

  if p_reason is null then
    insert into public.support_messages (organization_id,conversation_id,role,body,created_at)
      values (p_org,p_conversation_id,'assistant',btrim(p_answer),occurred_at);
    update public.support_threads set updated_at = occurred_at where organization_id = p_org and id = p_conversation_id;
  else
    episode := saints_private.support_open_handoff(p_org,p_conversation_id,p_reason);
    update public.support_messages set handoff_id = episode where organization_id = p_org and id = p_message_id;
  end if;
  return jsonb_build_object('applied',true,'episode_id',episode);
end;
$$;

create function public.support_claim_alert(p_org uuid,p_episode_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.support_handoffs set alert_status = 'claimed'
    where organization_id = p_org and id = p_episode_id and alert_status = 'pending'
      and alert_recipient_id is not null and closed_at is null and claimed_at is null;
  return found;
end;
$$;

create function public.support_finish_alert(p_org uuid,p_episode_id uuid,p_result text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_result is null or p_result not in ('delivered','failed','unknown') then
    raise exception 'Invalid support alert result' using errcode = '22023';
  end if;
  update public.support_handoffs set alert_status = p_result
    where organization_id = p_org and id = p_episode_id and alert_status = 'claimed';
  return found;
end;
$$;

create function public.support_assume(p_org uuid,p_conversation_id uuid,p_expected_revision integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  thread public.support_threads%rowtype;
  display_name text;
  occurred_at timestamptz;
begin
  perform saints_private.support_operator_role(p_org,actor);
  select * into thread from public.support_threads
  where organization_id = p_org and id = p_conversation_id for update;
  if not found or thread.state <> 'waiting_human' or thread.revision is distinct from p_expected_revision then
    return false;
  end if;
  select nullif(btrim(w.display_name),'') into display_name
  from public.personal_workspaces as w where w.owner_id = actor;
  occurred_at := clock_timestamp();
  update public.support_handoffs
    set claimed_at = coalesce(claimed_at,greatest(queued_at,occurred_at))
    where organization_id = p_org and conversation_id = p_conversation_id and closed_at is null;
  if not found then return false; end if;
  update public.support_threads
    set state = 'human',assignee_id = actor,assignee_label = coalesce(display_name,'Integrante da equipe'),
      revision = revision + 1,updated_at = occurred_at
    where organization_id = p_org and id = p_conversation_id;
  return true;
end;
$$;

create function public.support_release(p_org uuid,p_conversation_id uuid,p_expected_revision integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  member_role text;
  thread public.support_threads%rowtype;
  occurred_at timestamptz;
begin
  member_role := saints_private.support_operator_role(p_org,actor);
  select * into thread from public.support_threads
  where organization_id = p_org and id = p_conversation_id for update;
  if not found or thread.state <> 'human' or thread.revision is distinct from p_expected_revision then
    return false;
  end if;
  if thread.assignee_id is distinct from actor and member_role not in ('owner','admin') then
    raise exception 'Support assignee required' using errcode = '42501';
  end if;
  occurred_at := clock_timestamp();
  update public.support_handoffs set closed_at = greatest(claimed_at,occurred_at)
    where organization_id = p_org and conversation_id = p_conversation_id and closed_at is null;
  if not found then return false; end if;
  update public.support_threads
    set state = 'ai',assignee_id = null,assignee_label = null,revision = revision + 1,updated_at = occurred_at
    where organization_id = p_org and id = p_conversation_id;
  return true;
end;
$$;

create function public.support_reply(
  p_org uuid,p_conversation_id uuid,p_expected_revision integer,p_event_id uuid,p_text text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  thread public.support_threads%rowtype;
  existing public.support_messages%rowtype;
  occurred_at timestamptz;
begin
  perform saints_private.support_operator_role(p_org,actor);
  if p_event_id is null or p_text is null or char_length(btrim(p_text)) not between 1 and 2000 then
    raise exception 'Invalid operator message' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_org::text || ':' || p_event_id::text,0));
  select * into existing from public.support_messages where organization_id = p_org and event_id = p_event_id;
  if found then
    if existing.role <> 'human' or existing.body <> btrim(p_text)
      or existing.conversation_id is distinct from p_conversation_id or existing.actor_id is distinct from actor then
      raise exception 'Conflicting support event' using errcode = '22023';
    end if;
    return true;
  end if;
  select * into thread from public.support_threads
  where organization_id = p_org and id = p_conversation_id for update;
  if not found or thread.state <> 'human' or thread.revision is distinct from p_expected_revision then
    return false;
  end if;
  if thread.assignee_id is distinct from actor then
    raise exception 'Support assignee required' using errcode = '42501';
  end if;
  occurred_at := clock_timestamp();
  insert into public.support_messages (organization_id,conversation_id,role,body,created_at,event_id,actor_id)
    values (p_org,p_conversation_id,'human',btrim(p_text),occurred_at,p_event_id,actor);
  update public.support_threads set updated_at = occurred_at where organization_id = p_org and id = p_conversation_id;
  return true;
end;
$$;

revoke all on function public.support_receive(uuid,uuid,uuid,text,text,boolean),public.support_claim_turn(uuid,uuid),
  public.support_finish_turn(uuid,uuid,uuid,uuid,integer,text,text),public.support_claim_alert(uuid,uuid),
  public.support_finish_alert(uuid,uuid,text),public.support_assume(uuid,uuid,integer),public.support_release(uuid,uuid,integer),
  public.support_reply(uuid,uuid,integer,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.support_receive(uuid,uuid,uuid,text,text,boolean),public.support_claim_turn(uuid,uuid),
  public.support_finish_turn(uuid,uuid,uuid,uuid,integer,text,text),public.support_claim_alert(uuid,uuid),
  public.support_finish_alert(uuid,uuid,text) to service_role;
grant execute on function public.support_assume(uuid,uuid,integer),public.support_release(uuid,uuid,integer),
  public.support_reply(uuid,uuid,integer,uuid,text) to authenticated;
