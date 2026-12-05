create table public.ai_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  mode text not null default 'assistant' check (mode in ('assistant','focus','strategist','creator','analyst','executive')),
  language text not null default 'auto' check (language in ('auto','pt-BR','en','es')),
  tone text not null default 'natural' check (tone in ('natural','formal','direct')),
  detail text not null default 'balanced' check (detail in ('brief','balanced','detailed')),
  memory_enabled boolean not null default false
);

create table public.ai_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid,
  category text not null check (category in ('preference','objective','procedure','project')),
  content text not null check (char_length(btrim(content)) between 1 and 500),
  created_at timestamptz not null default now(),
  foreign key (user_id, project_id) references public.ai_projects (user_id, id) on delete cascade,
  check ((category = 'project') = (project_id is not null))
);
create index ai_memories_recent on public.ai_memories (user_id, project_id, created_at desc, id);
create unique index ai_memories_distinct on public.ai_memories
  (user_id, project_id, category, lower(btrim(content))) nulls not distinct;

alter table public.ai_profiles enable row level security;
alter table public.ai_memories enable row level security;
revoke all on public.ai_profiles, public.ai_memories from public, anon, authenticated;
grant select on public.ai_profiles, public.ai_memories to authenticated;
grant insert (mode, language, tone, detail, memory_enabled),
  update (mode, language, tone, detail, memory_enabled) on public.ai_profiles to authenticated;
grant insert (project_id, category, content), update (content) on public.ai_memories to authenticated;
grant delete on public.ai_memories to authenticated;

create policy "Owners read their AI profile" on public.ai_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Owners create their AI profile" on public.ai_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Owners edit their AI profile" on public.ai_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Owners read their memories" on public.ai_memories for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Owners create their memories with consent" on public.ai_memories for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.ai_profiles profile where profile.user_id = (select auth.uid()) and profile.memory_enabled
  ));
create policy "Owners edit their memories" on public.ai_memories for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Owners delete their memories" on public.ai_memories for delete to authenticated
  using (user_id = (select auth.uid()));

create function saints_private.limit_ai_memories() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('saints.memory:' || new.user_id::text, 0));
  if (select count(*) from public.ai_memories memory where memory.user_id = new.user_id) >= 100 then
    raise check_violation using message = 'AI memory capacity reached';
  end if;
  return new;
end;
$$;
revoke all on function saints_private.limit_ai_memories() from public, anon, authenticated;
create trigger limit_ai_memories before insert on public.ai_memories
  for each row execute function saints_private.limit_ai_memories();
alter table public.ai_conversations
  add column favorite boolean not null default false,
  add column archived boolean not null default false;
grant update (favorite, archived) on public.ai_conversations to authenticated;
