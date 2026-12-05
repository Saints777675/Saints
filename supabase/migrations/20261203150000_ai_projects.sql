create table public.ai_projects (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  title text not null check (title = btrim(title) and char_length(title) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create unique index ai_projects_title on public.ai_projects(user_id, lower(title));
alter table public.ai_projects enable row level security;
revoke all on public.ai_projects from public, anon, authenticated;
grant select, insert (id, title) on public.ai_projects to authenticated;
create policy "Read own projects" on public.ai_projects for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Create own projects" on public.ai_projects for insert to authenticated
  with check (user_id = (select auth.uid()));

alter table public.ai_conversations add column project_id uuid;
alter table public.ai_conversations add constraint ai_conversations_project_owner
  foreign key (user_id, project_id) references public.ai_projects(user_id, id)
  on delete set null (project_id);
grant update (project_id) on public.ai_conversations to authenticated;

create function public.import_ai_projects(projects jsonb, links jsonb, confirm boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  item record;
  matches_project boolean;
  current_project uuid;
  new_projects int := 0;
  new_links int := 0;
  existing int := 0;
  conflicts int := 0;
  eligible uuid[] := '{}';
begin
  if owner_id is null then raise insufficient_privilege; end if;
  if projects is null or links is null or confirm is null
    or jsonb_typeof(projects) <> 'array' or jsonb_typeof(links) <> 'array'
    or jsonb_array_length(projects) > 100 or jsonb_array_length(links) > 1000 then
    raise invalid_parameter_value;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 20261203));
  for item in select * from jsonb_to_recordset(projects) as incoming(id uuid, title text)
  loop
    if item.id is null or item.title is null or item.title <> btrim(item.title)
      or char_length(item.title) not between 1 and 80 then raise invalid_parameter_value; end if;
    if exists (select 1 from public.ai_projects p where p.user_id = owner_id and p.id = item.id and p.title = item.title) then
      existing := existing + 1;
    elsif exists (select 1 from public.ai_projects p where p.user_id = owner_id and (p.id = item.id or lower(p.title) = lower(item.title))) then
      conflicts := conflicts + 1;
      continue;
    else
      if confirm then
        insert into public.ai_projects(id, title) values (item.id, item.title) on conflict do nothing;
        if not found then
          conflicts := conflicts + 1;
          continue;
        end if;
      end if;
      new_projects := new_projects + 1;
    end if;
    eligible := array_append(eligible, item.id);
  end loop;

  for item in select * from jsonb_to_recordset(links) as incoming(conversation uuid, project uuid)
  loop
    matches_project := coalesce(item.project = any(eligible), false);
    select c.project_id into current_project from public.ai_conversations c
      where c.id = item.conversation and c.user_id = owner_id;
    if not matches_project or not found then
      conflicts := conflicts + 1;
    elsif current_project = item.project then
      existing := existing + 1;
    elsif current_project is not null then
      conflicts := conflicts + 1;
    else
      if confirm then
        update public.ai_conversations set project_id = item.project
          where id = item.conversation and user_id = owner_id and project_id is null;
        if not found then
          conflicts := conflicts + 1;
          continue;
        end if;
      end if;
      new_links := new_links + 1;
    end if;
  end loop;
  return jsonb_build_object('projects',new_projects,'links',new_links,'existing',existing,'conflicts',conflicts);
end;
$$;
revoke all on function public.import_ai_projects(jsonb,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.import_ai_projects(jsonb,jsonb,boolean) to authenticated;
