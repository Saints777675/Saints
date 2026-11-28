create table public.workspace_feedback (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid()
    references public.personal_workspaces(owner_id) on delete cascade,
  category text not null check (category in (
    'Sugerir funcionalidade', 'Reportar problema', 'Solicitar integração',
    'Avaliar experiência', 'Deixar comentário'
  )),
  rating smallint check (rating between 1 and 5),
  message text not null check (char_length(btrim(message)) between 10 and 1000),
  created_at timestamptz not null default now()
);

create index workspace_feedback_owner_idx on public.workspace_feedback(owner_id);
alter table public.workspace_feedback enable row level security;
revoke all on public.workspace_feedback from public, anon, authenticated;
grant insert (category, rating, message) on public.workspace_feedback to authenticated;

create policy "Submit own workspace feedback" on public.workspace_feedback
  for insert to authenticated with check (owner_id = (select auth.uid()));
