create table public.personal_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  display_name text not null check (char_length(btrim(display_name)) between 2 and 100),
  segment text not null default '' check (char_length(segment) <= 80),
  objective text not null default '' check (char_length(objective) <= 120),
  created_at timestamptz not null default now()
);

alter table public.personal_workspaces enable row level security;
revoke all on public.personal_workspaces from public, anon, authenticated;
grant select, insert on public.personal_workspaces to authenticated;
grant update (name, display_name, segment, objective) on public.personal_workspaces to authenticated;

create policy "Read own workspace" on public.personal_workspaces
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "Insert own workspace" on public.personal_workspaces
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Update own workspace" on public.personal_workspaces
  for update to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
