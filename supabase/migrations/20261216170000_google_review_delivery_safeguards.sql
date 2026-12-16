-- Invite creation and delivery are separate operations. Only the guarded RPCs are public.
revoke execute on function public.create_google_review_invite(uuid, uuid, uuid, uuid, text, text, text, text, text) from authenticated;
revoke execute on function public.update_google_review_invite_status(uuid, uuid, text, text, text) from authenticated;

alter table public.google_review_invites
  add column manual_consent_confirmed_at timestamptz,
  add column simulated_click_count integer not null default 0 check (simulated_click_count >= 0);

update public.google_review_invites
set simulated_click_count = click_count, click_count = 0
where channel = 'simulated' and click_count > 0;

-- Preserve only the information needed to prevent a second invite after erasure.
create table saints_private.retired_google_review_deals (
  organization_id uuid not null,
  crm_id uuid not null,
  opportunity_id uuid not null,
  primary key (organization_id, opportunity_id),
  foreign key (organization_id, crm_id, opportunity_id)
    references public.crm_opportunities(organization_id, crm_id, id) on delete cascade
);
alter table saints_private.retired_google_review_deals enable row level security;
revoke all on saints_private.retired_google_review_deals from public, anon, authenticated;

create function saints_private.review_contact_lock(org uuid, contact uuid) returns void
language sql set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(org::text || ':contact:' || contact::text, 0))
$$;
revoke all on function saints_private.review_contact_lock(uuid, uuid) from public, anon, authenticated;

create function saints_private.lock_review_preference() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform saints_private.review_contact_lock(old.organization_id, old.contact_id);
    return old;
  end if;
  perform saints_private.review_contact_lock(new.organization_id, new.contact_id);
  return new;
end;
$$;
revoke all on function saints_private.lock_review_preference() from public, anon, authenticated;
create trigger lock_review_preference before insert or update or delete on public.google_review_opt_outs
for each row execute function saints_private.lock_review_preference();

create function saints_private.neutral_review_invite_text(company text, contact text, token text)
returns text language sql immutable set search_path = '' as $$
  with names as (
    select btrim(regexp_replace(coalesce(company, ''), '[[:space:]]+', ' ', 'g')) as company_name,
           btrim(regexp_replace(coalesce(contact, ''), '[[:space:]]+', ' ', 'g')) as contact_name
  )
  select 'Olá' ||
    case when contact_name ~ '^[[:alpha:][:digit:] .&''-]{1,90}$'
      and contact_name !~* '(estrela|nota|desconto|brinde|cupom|pr[eê]mio|sorteio|positiv)' then ', ' || contact_name else '' end ||
    '! Obrigado por escolher ' ||
    case when company_name ~ '^[[:alpha:][:digit:] .&''-]{1,100}$'
      and company_name !~* '(estrela|nota|desconto|brinde|cupom|pr[eê]mio|sorteio|positiv)' then company_name else 'nossa empresa' end ||
    E'.\n\nQuando puder, compartilhe sua opinião sincera sobre o atendimento no Google: /r/' || token ||
    E'\n\nSe preferir também enviar um comentário reservado para nossa equipe, acesse: /r/' || token || '/feedback'
  from names
$$;
revoke all on function saints_private.neutral_review_invite_text(text, text, text) from public, anon, authenticated;

create function public.prepare_google_review_invite(
  p_org uuid, p_crm_id uuid, p_opportunity_id uuid, p_idempotency_key uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  deal public.crm_opportunities%rowtype;
  company text;
  token text := replace(gen_random_uuid()::text, '-', '') || left(replace(gen_random_uuid()::text, '-', ''), 16);
begin
  perform saints_private.review_actor_role(p_org, auth.uid(), false);
  select * into deal from public.crm_opportunities
  where organization_id = p_org and crm_id = p_crm_id and id = p_opportunity_id for update;
  if not found then raise exception 'Deal not found' using errcode = 'P0002'; end if;
  if deal.contact_id is null then raise exception 'Invite requires a registered contact' using errcode = '23514'; end if;
  select business_name into company from public.organization_business_profiles
  where organization_id = p_org for share;
  perform saints_private.review_contact_lock(p_org, deal.contact_id);
  if exists (
    select 1 from public.google_review_opt_outs where organization_id = p_org and contact_id = deal.contact_id
  ) then
    raise exception 'Contact opted out of review invites' using errcode = '23514';
  end if;
  if exists (
    select 1 from saints_private.retired_google_review_deals where organization_id = p_org and opportunity_id = p_opportunity_id
  ) then
    raise exception 'Deal already received a review invite' using errcode = '23514';
  end if;
  return public.create_google_review_invite(
    p_org, p_crm_id, p_opportunity_id, p_idempotency_key, 'manual', 'pending',
    saints_private.neutral_review_invite_text(company, deal.contact, token), '', token
  );
end;
$$;
revoke all on function public.prepare_google_review_invite(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.prepare_google_review_invite(uuid, uuid, uuid, uuid) to authenticated;

create function public.transition_google_review_invite(
  p_org uuid, p_invite_id uuid, p_next_status text, p_channel text, p_failure_reason text,
  p_permission_confirmed boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  invite public.google_review_invites%rowtype;
  changed jsonb;
  interval_days integer;
begin
  perform saints_private.review_actor_role(p_org, auth.uid(), false);
  if p_next_status = 'cancelled' then
    return public.update_google_review_invite_status(p_org, p_invite_id, 'cancelled', null, '');
  end if;
  if p_channel = 'manual' then
    if p_next_status is distinct from 'sent' or p_permission_confirmed is distinct from true then
      raise exception 'Manual delivery and consent must be confirmed' using errcode = '23514';
    end if;
  elsif p_channel is distinct from 'simulated' or p_next_status is null or p_next_status not in ('sent', 'failed') then
    raise exception 'Invalid invite transition' using errcode = '22023';
  end if;

  select * into invite from public.google_review_invites
  where organization_id = p_org and id = p_invite_id;
  if not found then raise exception 'Invite not found' using errcode = 'P0002'; end if;
  if invite.status = 'sent' and invite.channel = p_channel and p_next_status = 'sent' then
    return to_jsonb(invite);
  end if;
  if not exists (
    select 1 from public.crm_opportunities d where d.organization_id = p_org
      and d.crm_id = invite.crm_id and d.id = invite.opportunity_id and d.outcome = 'won'
      and d.contact_id = invite.contact_id for share
  ) then
    raise exception 'Invite no longer has an eligible contact' using errcode = '23514';
  end if;
  select p.google_reviews_min_interval_days into interval_days from public.organization_business_profiles p
  where p.organization_id = p_org and p.google_reviews_enabled and p.google_review_url = invite.destination_url for share;
  if not found then raise exception 'Invite destination changed or disabled' using errcode = '23514'; end if;
  perform saints_private.review_contact_lock(p_org, invite.contact_id);
  if exists (
    select 1 from public.google_review_invites previous
    where previous.organization_id = p_org and previous.contact_id = invite.contact_id
      and previous.id <> invite.id and previous.status = 'sent'
      and previous.sent_at > statement_timestamp() - make_interval(days => interval_days)
  ) then
    raise exception 'Minimum interval between review invites not elapsed' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.google_review_opt_outs where organization_id = p_org and contact_id = invite.contact_id
  ) then
    raise exception 'Contact opted out of review invites' using errcode = '23514';
  end if;
  if greatest(invite.created_at, invite.sent_at) < statement_timestamp() - interval '30 days' then
    raise exception 'Invite expired' using errcode = '23514';
  end if;
  changed := public.update_google_review_invite_status(p_org, p_invite_id, p_next_status, p_channel, p_failure_reason);
  if changed ->> 'channel' <> p_channel then
    raise exception 'Invite already finalized in another channel' using errcode = '23514';
  end if;
  if p_channel = 'manual' then
    update public.google_review_invites
    set manual_consent_confirmed_at = coalesce(manual_consent_confirmed_at, clock_timestamp())
    where organization_id = p_org and id = p_invite_id returning * into invite;
    return to_jsonb(invite);
  end if;
  return changed;
end;
$$;
revoke all on function public.transition_google_review_invite(uuid, uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.transition_google_review_invite(uuid, uuid, text, text, text, boolean) to authenticated;

-- Keep a contact's current communication preference when erasing their activity.
create or replace function public.delete_contact_review_history(p_org uuid, p_contact_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  removed integer;
begin
  if p_org is null or p_contact_id is null then
    raise exception 'Invalid contact history delete input' using errcode = '22023';
  end if;
  perform saints_private.review_actor_role(p_org, auth.uid(), true);
  if not exists (select 1 from public.commercial_contacts c where c.organization_id = p_org and c.id = p_contact_id) then
    raise exception 'Contact not found' using errcode = 'P0002';
  end if;
  perform saints_private.review_contact_lock(p_org, p_contact_id);
  insert into saints_private.retired_google_review_deals (organization_id, crm_id, opportunity_id)
  select organization_id, crm_id, opportunity_id from public.google_review_invites
  where organization_id = p_org and contact_id = p_contact_id and status = 'sent'
  on conflict do nothing;
  delete from public.google_review_private_feedback where organization_id = p_org and contact_id = p_contact_id;
  delete from public.google_review_invites where organization_id = p_org and contact_id = p_contact_id;
  get diagnostics removed = row_count;
  return removed;
end;
$$;

-- Refresh unsent legacy text while retaining the historical text of sent invitations.
update public.google_review_invites i
set invite_text = saints_private.neutral_review_invite_text(p.business_name, i.contact_label, i.public_token)
from public.organization_business_profiles p
where p.organization_id = i.organization_id and i.status in ('pending', 'failed');

create function public.read_google_review_summary(p_org uuid, p_opportunity_id uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'sent', count(*) filter (where status = 'sent' and channel = 'manual' and manual_consent_confirmed_at is not null),
    'simulatedSent', count(*) filter (where status = 'sent' and channel = 'simulated'),
    'pending', count(*) filter (where status = 'pending'),
    'failed', count(*) filter (where status = 'failed'),
    'cancelled', count(*) filter (where status = 'cancelled'),
    'clicks', coalesce(sum(click_count), 0),
    'simulatedClicks', coalesce(sum(simulated_click_count), 0),
    'privateFeedbacks', (
      select count(*) from public.google_review_private_feedback f
      join public.google_review_invites i on i.organization_id = f.organization_id and i.id = f.invite_id
      where f.organization_id = p_org and (p_opportunity_id is null or i.opportunity_id = p_opportunity_id)
    )
  ) from public.google_review_invites
  where organization_id = p_org and (p_opportunity_id is null or opportunity_id = p_opportunity_id)
$$;
revoke all on function public.read_google_review_summary(uuid, uuid) from public, anon, authenticated;
grant execute on function public.read_google_review_summary(uuid, uuid) to authenticated;

create function saints_private.active_google_review_invite(p_token text)
returns table (id uuid, organization_id uuid, contact_id uuid, business_name text, destination_url text)
language sql stable set search_path = '' as $$
  select i.id, i.organization_id, i.contact_id, p.business_name, i.destination_url
  from public.google_review_invites i
  join public.organization_business_profiles p on p.organization_id = i.organization_id
  where p_token ~ '^[a-f0-9]{32,64}$' and i.public_token = p_token and i.status <> 'cancelled'
    and greatest(i.created_at, i.sent_at) >= statement_timestamp() - interval '30 days'
    and p.google_reviews_enabled and p.google_review_url = i.destination_url
    and saints_private.valid_google_review_url(p.google_review_url)
    and (i.status = 'sent' or not exists (
      select 1 from public.google_review_opt_outs o where o.organization_id = i.organization_id and o.contact_id = i.contact_id
    ))
$$;
revoke all on function saints_private.active_google_review_invite(text) from public, anon, authenticated;

create or replace function public.resolve_google_review_click(p_token text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  invite record;
begin
  select * into invite from saints_private.active_google_review_invite(p_token);
  if not found then return null; end if;
  update public.google_review_invites set
    click_count = click_count + (channel = 'manual')::integer,
    simulated_click_count = simulated_click_count + (channel = 'simulated')::integer,
    last_clicked_at = statement_timestamp(), updated_at = statement_timestamp()
  where id = invite.id and organization_id = invite.organization_id and status <> 'cancelled'
    and (last_clicked_at is null or last_clicked_at <= statement_timestamp() - interval '1 second');
  return invite.destination_url;
end;
$$;

create or replace function public.read_google_review_landing(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'business_name', invite.business_name,
    'destination_url', invite.destination_url,
    'feedback_submitted', exists (
      select 1 from public.google_review_private_feedback f
      where f.organization_id = invite.organization_id and f.invite_id = invite.id
    )
  ) from saints_private.active_google_review_invite(p_token) invite
$$;

create or replace function public.submit_google_review_private_feedback(p_token text, p_category text, p_message text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  invite record;
  message text := btrim(coalesce(p_message, ''));
begin
  if p_category is null or p_category not in ('Atendimento', 'Qualidade do serviço', 'Prazo e agendamento', 'Sugestão de melhoria', 'Outro comentário')
    or char_length(message) not between 10 and 1000 then
    raise exception 'Invalid private review feedback' using errcode = '22023';
  end if;
  select * into invite from saints_private.active_google_review_invite(p_token);
  if not found then raise exception 'Review invite not found' using errcode = 'P0002'; end if;
  perform 1 from public.google_review_invites where id = invite.id and organization_id = invite.organization_id
    and status <> 'cancelled' for share;
  if not found then raise exception 'Review invite not found' using errcode = 'P0002'; end if;
  insert into public.google_review_private_feedback(organization_id, invite_id, contact_id, category, message)
  values (invite.organization_id, invite.id, invite.contact_id, p_category, message)
  on conflict (organization_id, invite_id) do nothing;
  return jsonb_build_object('saved', true, 'destination_url', invite.destination_url);
end;
$$;
