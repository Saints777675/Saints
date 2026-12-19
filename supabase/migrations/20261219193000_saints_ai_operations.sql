-- Stage 10: Saints IA operations audit trail (2-step proposals, WhatsApp drafts, reads)
-- and org-scoped AI media assets (images & videos) for any workspace segment.

create table public.organization_ai_tool_audits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  actor_role text not null check (actor_role in ('owner', 'admin', 'member', 'viewer')),
  action_kind text not null check (action_kind in ('read', 'write', 'whatsapp', 'media', 'help')),
  tool_name text not null check (btrim(tool_name) <> '' and char_length(tool_name) <= 80),
  status text not null check (status in (
    'pending_confirmation',
    'confirmed',
    'cancelled',
    'expired',
    'executed',
    'rejected',
    'failed'
  )),
  summary text not null default '' check (char_length(summary) <= 600),
  payload jsonb not null default '{}'::jsonb,
  before_snapshot jsonb,
  after_snapshot jsonb,
  result_summary text check (result_summary is null or char_length(result_summary) <= 800),
  owner_only boolean not null default false,
  confirmed_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz,
  decided_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique (organization_id, id),
  check (status <> 'pending_confirmation' or (action_kind = 'write' and expires_at is not null)),
  check (status <> 'confirmed' or (confirmed_by is not null and decided_at is not null)),
  check (status <> 'cancelled' or decided_at is not null)
);

create index organization_ai_tool_audits_org_created
  on public.organization_ai_tool_audits (organization_id, created_at desc, id desc);
create index organization_ai_tool_audits_pending
  on public.organization_ai_tool_audits (organization_id, status, expires_at)
  where status = 'pending_confirmation';

create table public.organization_ai_media_assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  prompt text not null check (btrim(prompt) <> '' and char_length(prompt) <= 1200),
  title text not null default '' check (char_length(title) <= 120),
  aspect_ratio text not null default '1:1' check (aspect_ratio in ('1:1', '4:5', '9:16', '16:9')),
  provider_mode text not null check (provider_mode in ('live', 'simulated')),
  provider_label text not null default '' check (char_length(provider_label) <= 100),
  mime_type text not null check (char_length(mime_type) between 3 and 80),
  data_uri text not null check (char_length(data_uri) between 10 and 250000),
  poster_uri text check (poster_uri is null or char_length(poster_uri) <= 150000),
  notice text not null default '' check (char_length(notice) <= 300),
  saved_to_library boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  unique (organization_id, id)
);

create index organization_ai_media_assets_org_created
  on public.organization_ai_media_assets (organization_id, created_at desc, id desc);
create index organization_ai_media_assets_quota
  on public.organization_ai_media_assets (organization_id, kind, created_at desc);

alter table public.organization_ai_tool_audits enable row level security;
alter table public.organization_ai_media_assets enable row level security;

revoke all on public.organization_ai_tool_audits, public.organization_ai_media_assets
  from public, anon, authenticated;

grant select on public.organization_ai_tool_audits, public.organization_ai_media_assets
  to authenticated;

grant insert (
  organization_id,
  actor_id,
  actor_role,
  action_kind,
  tool_name,
  status,
  summary,
  payload,
  before_snapshot,
  after_snapshot,
  result_summary,
  owner_only,
  expires_at
) on public.organization_ai_tool_audits to authenticated;

grant update (
  status,
  result_summary,
  confirmed_by,
  decided_at
) on public.organization_ai_tool_audits to authenticated;

grant insert (
  organization_id,
  actor_id,
  kind,
  prompt,
  title,
  aspect_ratio,
  provider_mode,
  provider_label,
  mime_type,
  data_uri,
  poster_uri,
  notice,
  saved_to_library
) on public.organization_ai_media_assets to authenticated;

grant update (
  saved_to_library,
  title
) on public.organization_ai_media_assets to authenticated;

-- Audit policies (work in ANY workspace segment: estetica_automotiva or general)
create policy ai_tool_audits_read on public.organization_ai_tool_audits
  for select to authenticated
  using (exists (
    select 1 from public.organization_members m
    where m.organization_id = organization_ai_tool_audits.organization_id
      and m.user_id = (select auth.uid())
  ));

create policy ai_tool_audits_insert on public.organization_ai_tool_audits
  for insert to authenticated
  with check (
    actor_id = (select auth.uid())
    and exists (
      select 1 from public.organization_members m
      where m.organization_id = organization_ai_tool_audits.organization_id
        and m.user_id = (select auth.uid())
        and m.role = organization_ai_tool_audits.actor_role
        and (
          organization_ai_tool_audits.action_kind in ('read', 'help')
          or (
            m.role in ('owner', 'admin', 'member')
            and (not organization_ai_tool_audits.owner_only or m.role = 'owner')
          )
        )
    )
  );

create policy ai_tool_audits_decide on public.organization_ai_tool_audits
  for update to authenticated
  using (
    status = 'pending_confirmation'
    and exists (
      select 1 from public.organization_members m
      where m.organization_id = organization_ai_tool_audits.organization_id
        and m.user_id = (select auth.uid())
        and m.role in ('owner', 'admin', 'member')
        and (not organization_ai_tool_audits.owner_only or m.role = 'owner')
    )
  )
  with check (
    status in ('confirmed', 'cancelled', 'expired', 'failed')
    and (status <> 'confirmed' or confirmed_by = (select auth.uid()))
    and exists (
      select 1 from public.organization_members m
      where m.organization_id = organization_ai_tool_audits.organization_id
        and m.user_id = (select auth.uid())
        and m.role in ('owner', 'admin', 'member')
        and (not organization_ai_tool_audits.owner_only or m.role = 'owner')
    )
  );

-- Media asset policies (work in ANY workspace segment)
create policy ai_media_assets_read on public.organization_ai_media_assets
  for select to authenticated
  using (exists (
    select 1 from public.organization_members m
    where m.organization_id = organization_ai_media_assets.organization_id
      and m.user_id = (select auth.uid())
  ));

create policy ai_media_assets_insert on public.organization_ai_media_assets
  for insert to authenticated
  with check (
    actor_id = (select auth.uid())
    and exists (
      select 1 from public.organization_members m
      where m.organization_id = organization_ai_media_assets.organization_id
        and m.user_id = (select auth.uid())
        and m.role in ('owner', 'admin', 'member')
    )
  );

create policy ai_media_assets_update on public.organization_ai_media_assets
  for update to authenticated
  using (exists (
    select 1 from public.organization_members m
    where m.organization_id = organization_ai_media_assets.organization_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin', 'member')
  ))
  with check (exists (
    select 1 from public.organization_members m
    where m.organization_id = organization_ai_media_assets.organization_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin', 'member')
  ));
