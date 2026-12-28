alter table public.organization_service_catalog
  add column is_package boolean not null default false,
  add column package_items text not null default '' check (char_length(package_items) <= 400),
  add column price_hatch_cents integer check (price_hatch_cents is null or price_hatch_cents between 0 and 999999999),
  add column price_sedan_cents integer check (price_sedan_cents is null or price_sedan_cents between 0 and 999999999),
  add column price_suv_cents integer check (price_suv_cents is null or price_suv_cents between 0 and 999999999),
  add column price_picape_cents integer check (price_picape_cents is null or price_picape_cents between 0 and 999999999);

grant insert (is_package, package_items, price_hatch_cents, price_sedan_cents, price_suv_cents, price_picape_cents),
  update (is_package, package_items, price_hatch_cents, price_sedan_cents, price_suv_cents, price_picape_cents)
  on public.organization_service_catalog to authenticated;

create function saints_private.quote_approved_receipt(p_org uuid, p_document_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'pix_key', (
      select nullif(btrim(bp.pix_key), '')
      from public.organization_business_profiles bp
      where bp.organization_id = p_org
    ),
    'reservation', (
      select jsonb_build_object(
        'box_name', res.name,
        'starts_at', r.starts_at,
        'ends_at', r.ends_at,
        'status', r.status,
        'time_zone', o.time_zone
      )
      from public.organization_resource_reservations r
      join public.organization_schedulable_resources res
        on res.organization_id = r.organization_id and res.id = r.resource_id
      join public.organizations o
        on o.id = r.organization_id
      where r.organization_id = p_org
        and r.quote_document_id = p_document_id
        and r.kind = 'reservation'
        and r.status in ('pending_confirmation', 'confirmed', 'completed')
      order by
        case r.status when 'confirmed' then 0 when 'pending_confirmation' then 1 else 2 end,
        r.starts_at desc,
        r.created_at desc
      limit 1
    )
  ));
$$;
revoke all on function saints_private.quote_approved_receipt(uuid, uuid) from public, anon, authenticated;

create function public.read_studio_quote_receipt(p_org uuid, p_document_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or p_org is null or not exists (
    select 1
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = p_org
      and m.user_id = actor
      and o.segment = 'estetica_automotiva'
      and m.role in ('owner', 'admin', 'member', 'viewer')
  ) then
    raise sqlstate '42501';
  end if;

  if p_document_id is null or not exists (
    select 1
    from public.commercial_documents d
    where d.organization_id = p_org
      and d.id = p_document_id
      and d.quote_asset_id is not null
      and d.quote_decision = 'approved'
  ) then
    return null;
  end if;

  return jsonb_strip_nulls(saints_private.quote_approved_receipt(p_org, p_document_id));
end;
$$;
revoke all on function public.read_studio_quote_receipt(uuid, uuid) from public, anon, authenticated;
grant execute on function public.read_studio_quote_receipt(uuid, uuid) to authenticated;

create or replace function public.read_studio_quote_link(token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  link saints_private.commercial_quote_links := saints_private.admit_studio_quote_link(token);
  result jsonb;
  quote_status text;
begin
  if link.token_hash is null then return null; end if;
  select
    jsonb_build_object(
      'studio', q.quote_details->'studio',
      'vehicle', q.quote_details->'vehicle',
      'lines', (
        select jsonb_agg(item - 'service' order by ord)
        from jsonb_array_elements(q.quote_details->'lines') with ordinality as items(item, ord)
      ),
      'total_cents', q.total_cents,
      'expires_on', q.expires_on,
      'status', q.status
    ),
    q.status
  into result, quote_status
  from public.studio_quote_listing q
  where q.organization_id = link.organization_id
    and q.id = link.document_id
    and q.current_version = link.version
    and q.quote_sent_at is not null;

  if result is null then
    return null;
  end if;

  if quote_status = 'approved' then
    return result || jsonb_strip_nulls(saints_private.quote_approved_receipt(link.organization_id, link.document_id));
  end if;

  return result;
end;
$$;

create or replace function public.decide_studio_quote_link(token text, decision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  link saints_private.commercial_quote_links;
  quote public.commercial_documents;
  stamp timestamptz;
begin
  if decision is null or decision not in ('approved', 'declined') then raise sqlstate '23514'; end if;
  link := saints_private.admit_studio_quote_link(token);
  if link.token_hash is null then return jsonb_build_object('error', 'not_found'); end if;
  select * into quote from public.commercial_documents d
    where d.organization_id = link.organization_id and d.id = link.document_id
      and d.current_version = link.version and d.quote_sent_at is not null
    for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  stamp := clock_timestamp();
  if quote.quote_decision is not null then return jsonb_build_object('error', 'quote_decided', 'status', quote.quote_decision); end if;
  if quote.quote_expires_at <= stamp then return jsonb_build_object('error', 'quote_expired', 'status', 'expired'); end if;
  update public.commercial_documents d
    set quote_decision = decision,
        quote_decided_at = stamp,
        approved_version = case when decision = 'approved' then link.version end
    where d.organization_id = link.organization_id and d.id = link.document_id;
  if decision = 'approved' then
    return jsonb_build_object('status', 'approved')
      || jsonb_strip_nulls(saints_private.quote_approved_receipt(link.organization_id, link.document_id));
  end if;
  return jsonb_build_object('status', decision);
end;
$$;

revoke all on function public.read_studio_quote_link(text), public.decide_studio_quote_link(text, text)
  from public, anon, authenticated;
grant execute on function public.read_studio_quote_link(text), public.decide_studio_quote_link(text, text)
  to anon, authenticated;
