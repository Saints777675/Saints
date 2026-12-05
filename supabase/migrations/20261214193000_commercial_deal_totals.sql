alter table public.crm_opportunities add column amount_confirmed_cents integer,
  add constraint crm_opportunity_confirmed_amount_matches check (
    amount_confirmed_cents is null or (amount_cents is not null and amount_confirmed_cents = amount_cents)
  );
grant update (amount_confirmed_cents) on public.crm_opportunities to authenticated;

create function saints_private.check_commercial_amount_confirmation() returns trigger
language plpgsql set search_path = '' as $$
declare
  stage_label text := regexp_replace(lower(normalize(new.stage, NFD)), U&'[\0300-\036f]', '', 'g');
  closed boolean := new.outcome = 'won' or (
    new.outcome = 'open' and stage_label !~ 'retorn|adiad|acompanham|paus|follow.?up|perdid'
    and stage_label ~ 'fechad|agendad|conclu|ganh|aprov|contrat'
  );
begin
  if new.amount_confirmed_cents is null then return new; end if;
  if tg_op = 'UPDATE' and new.amount_confirmed_cents is not distinct from old.amount_confirmed_cents then
    if new.amount_cents is distinct from old.amount_cents
      or not closed or (old.outcome = 'won' and new.outcome = 'open') then
      new.amount_confirmed_cents := null;
    end if;
    return new;
  end if;
  if not closed then
    raise exception 'Confirm amounts only for closed deals' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function saints_private.check_commercial_amount_confirmation() from public, anon, authenticated;
create trigger opportunity_amount_confirmation before insert or update of amount_cents, amount_confirmed_cents, stage, outcome
  on public.crm_opportunities for each row execute function saints_private.check_commercial_amount_confirmation();

create function public.commercial_deal_totals(
  org uuid, funnel uuid, selected_stage text, status text, owner uuid, tag text,
  favorites boolean, archived boolean, search_term text
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(summary)), '[]'::jsonb)
  from (
    select d.stage, d.outcome, count(*) as deals,
      coalesce(sum(d.amount_cents),0) as amount_cents,
      count(d.amount_confirmed_cents) as confirmed_deals,
      coalesce(sum(d.amount_confirmed_cents),0) as confirmed_cents
    from public.crm_opportunities d
    where d.organization_id = org
      and (d.archived_at is not null) = archived
      and (not favorites or d.favorite)
      and (funnel is null or d.crm_id = funnel)
      and (selected_stage is null or d.stage = selected_stage)
      and (status is null or d.outcome = status)
      and (owner is null or d.owner_id = owner)
      and (tag is null or d.tags @> array[tag])
      and (search_term is null or d.title ilike '%' || search_term || '%')
    group by d.stage,d.outcome
  ) summary;
$$;

revoke all on function public.commercial_deal_totals(uuid,uuid,text,text,uuid,text,boolean,boolean,text)
  from public, anon, authenticated, service_role;
grant execute on function public.commercial_deal_totals(uuid,uuid,text,text,uuid,text,boolean,boolean,text)
  to authenticated;
