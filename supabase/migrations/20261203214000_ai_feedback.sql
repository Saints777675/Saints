create table public.ai_feedback (
  conversation_id uuid not null,
  turn_id uuid not null,
  user_id uuid not null default auth.uid(),
  message_role text not null default 'assistant' check (message_role = 'assistant'),
  useful boolean not null,
  created_at timestamptz not null default now(),
  primary key (conversation_id, turn_id),
  foreign key (conversation_id, user_id) references public.ai_conversations (id, user_id) on delete cascade,
  foreign key (conversation_id, turn_id, message_role)
    references public.ai_messages (conversation_id, turn_id, role) on delete cascade
);

alter table public.ai_feedback enable row level security;
revoke all on public.ai_feedback from public, anon, authenticated;
grant select on public.ai_feedback to authenticated;
grant insert (conversation_id, turn_id, useful), update (useful) on public.ai_feedback to authenticated;
create policy "Owners read their AI feedback" on public.ai_feedback for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Owners create their AI feedback" on public.ai_feedback for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Owners edit their AI feedback" on public.ai_feedback for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
