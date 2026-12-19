alter table public.customer_assets add unique (organization_id,contact_id,id);
alter table public.commercial_documents
  add column quote_asset_id uuid,
  add column quote_expires_at timestamptz,
  add column quote_sent_at timestamptz,
  add column quote_decision text check (quote_decision in ('approved','declined')),
  add column quote_decided_at timestamptz,
  add foreign key (organization_id,contact_id,quote_asset_id)
    references public.customer_assets (organization_id,contact_id,id),
  add constraint commercial_quote_lifecycle check (
    (quote_asset_id is null and quote_expires_at is null and quote_sent_at is null and quote_decision is null and quote_decided_at is null)
    or (quote_asset_id is not null and kind='quote' and contact_id is not null and quote_expires_at is not null
      and (quote_decision is null)=(quote_decided_at is null)
      and (quote_sent_at is null or quote_sent_at < quote_expires_at)
      and (quote_decided_at is null or (quote_sent_at is not null and quote_decided_at >= quote_sent_at and quote_decided_at < quote_expires_at))
      and approved_version is not distinct from (case when quote_decision='approved' then current_version end))
  );
alter table public.commercial_document_versions
  add unique (organization_id,document_id,version),
  add column quote_details jsonb check (jsonb_typeof(quote_details)='object' and octet_length(quote_details::text)<=24000);
create index commercial_structured_quote_list on public.commercial_documents(organization_id,created_at desc,id)
  where quote_asset_id is not null;

create table saints_private.commercial_quote_links (
  token_hash bytea primary key check (octet_length(token_hash)=32),
  organization_id uuid not null,
  document_id uuid not null,
  version integer not null,
  created_at timestamptz not null default clock_timestamp(),
  rate_since timestamptz not null default clock_timestamp(),
  rate_count integer not null default 0 check (rate_count between 0 and 60),
  foreign key (organization_id,document_id,version)
    references public.commercial_document_versions(organization_id,document_id,version) on delete cascade
);
create index commercial_quote_links_document on saints_private.commercial_quote_links(organization_id,document_id);
alter table saints_private.commercial_quote_links enable row level security;
revoke all on saints_private.commercial_quote_links from public,anon,authenticated;

-- Keep the commercial writer, idempotency, snapshots and activity log shared with legacy documents.
alter function public.save_commercial_document(uuid,uuid,uuid,uuid,text,jsonb,integer,uuid) set schema saints_private;
revoke all on function saints_private.save_commercial_document(uuid,uuid,uuid,uuid,text,jsonb,integer,uuid) from public,anon,authenticated;

create function public.save_commercial_document(org uuid, document uuid, deal uuid, contact uuid, document_kind text, content jsonb, expected integer, request uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform saints_private.commercial_writer(org);
  if document is not null then
    perform from public.commercial_documents d where d.organization_id=org and d.id=document and d.quote_asset_id is null for update;
    if not found then raise sqlstate 'P0002'; end if;
  end if;
  return saints_private.save_commercial_document(org,document,deal,contact,document_kind,content,expected,request);
end;
$$;
revoke all on function public.save_commercial_document(uuid,uuid,uuid,uuid,text,jsonb,integer,uuid) from public,anon,authenticated;
grant execute on function public.save_commercial_document(uuid,uuid,uuid,uuid,text,jsonb,integer,uuid) to authenticated;

-- A signed-off structured quote has its own atomic public transition. Legacy approval retains all its checks.
drop trigger validate_commercial_document_approval on public.commercial_documents;
create trigger validate_commercial_document_approval
before update of approved_version on public.commercial_documents for each row
when (old.approved_version is distinct from new.approved_version and new.quote_asset_id is null)
execute function saints_private.validate_commercial_document_approval();

create function saints_private.quote_studio(org uuid) returns public.organizations
language plpgsql security definer set search_path = '' as $$
declare result public.organizations;
begin
  perform saints_private.commercial_writer(org);
  select o.* into result from public.organizations o join public.organization_members m on m.organization_id=o.id
    where o.id=org and o.segment='estetica_automotiva' and m.user_id=auth.uid() and m.role in ('owner','member');
  if not found then raise sqlstate '42501'; end if;
  return result;
end;
$$;
revoke all on function saints_private.quote_studio(uuid) from public,anon,authenticated;

create function public.save_studio_quote(org uuid, document uuid, expected integer, request uuid,
  contact uuid, asset uuid, title text, expires_on date, lines jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare studio public.organizations := saints_private.quote_studio(org); vehicle public.customer_assets;
  previous public.commercial_documents; person text; expiration timestamptz; normalized jsonb; details jsonb;
  saved_details jsonb; item jsonb; price bigint; quantity bigint; total bigint := 0;
  service_name text; content jsonb; identity uuid; item_text text;
begin
  if title is null or char_length(btrim(title)) not between 1 and 120 or expires_on is null
    or expires_on not between date '1900-01-01' and date '9999-12-30'
    or jsonb_typeof(lines) is distinct from 'array' then raise sqlstate '23514'; end if;
  if jsonb_array_length(lines) not between 1 and 20 then raise sqlstate '23514'; end if;
  expiration := ((expires_on+1)::timestamp at time zone studio.time_zone);
  if expiration<=clock_timestamp() then raise sqlstate '23514'; end if;
  if document is not null then
    select * into previous from public.commercial_documents d where d.organization_id=org and d.id=document and d.quote_asset_id is not null for update;
    if not found then raise sqlstate 'P0002'; end if;
    if previous.quote_sent_at is not null then raise sqlstate '40001'; end if;
    if previous.contact_id is distinct from contact or previous.quote_asset_id is distinct from asset then raise sqlstate '23514'; end if;
  end if;
  select * into vehicle from public.customer_assets a where a.organization_id=org and a.contact_id=contact and a.id=asset;
  if not found then raise sqlstate 'P0002'; end if;
  select c.name into person from public.commercial_contacts c where c.organization_id=org and c.id=contact and c.archived_at is null;
  if not found then raise sqlstate 'P0002'; end if;

  normalized := '[]'::jsonb;
  for item in select jsonb_array_elements(lines) loop
    if jsonb_typeof(item) is distinct from 'object' then raise sqlstate '23514'; end if;
    if (item - array['service','description','quantity','unit_cents']) <> '{}'::jsonb
      or coalesce(item->>'service','') !~ '^[0-9a-fA-F-]{36}$'
      or jsonb_typeof(item->'description') is distinct from 'string' or char_length(item->>'description')>400
      or jsonb_typeof(item->'quantity') is distinct from 'number' or coalesce(item->>'quantity','') !~ '^[1-9][0-9]{0,2}$'
      or jsonb_typeof(item->'unit_cents') is distinct from 'number' or coalesce(item->>'unit_cents','') !~ '^[0-9]{1,9}$'
    then raise sqlstate '23514'; end if;
    select s.name into service_name from public.organization_service_catalog s
      where s.organization_id=org and s.id=(item->>'service')::uuid and s.active for share;
    if not found then raise sqlstate 'P0002'; end if;
    quantity := (item->>'quantity')::bigint;
    price := (item->>'unit_cents')::bigint;
    total := total + quantity*price;
    normalized := normalized || jsonb_build_array(jsonb_build_object(
      'service',item->>'service','name',service_name,'description',btrim(item->>'description'),
      'quantity',quantity,'unit_cents',price));
  end loop;
  if total>999999999 then raise sqlstate '23514'; end if;
  details := jsonb_build_object('studio',studio.name,'vehicle',jsonb_build_object('brand',vehicle.brand,
    'model',vehicle.model,'plate',vehicle.identifier), 'lines',normalized);
  select string_agg((line->>'quantity') || ' × ' || (line->>'name'),E'\n' order by ord)
    into item_text from jsonb_array_elements(normalized) with ordinality as items(line,ord);
  content := jsonb_build_object('title',btrim(title),'scope','Serviços descritos nos itens do orçamento.',
    'terms','Valores válidos até a data informada.','items',left(item_text,1500),'brand',studio.name,
    'client_name',person,'amount_cents',total,'discount_cents',0,'expires_on',expires_on,'logo','');
  identity := saints_private.save_commercial_document(org,document,null,contact,'quote',content,expected,request);
  select v.quote_details into saved_details from public.commercial_document_versions v
    where v.organization_id=org and v.document_id=identity and v.request_id=request;
  if saved_details is not null then
    if saved_details is distinct from details or not exists (select from public.commercial_documents d
      where d.organization_id=org and d.id=identity and d.quote_asset_id=asset and d.contact_id=contact)
    then raise sqlstate '23505'; end if;
    return identity;
  end if;
  update public.commercial_documents d set quote_asset_id=asset,quote_expires_at=expiration where d.organization_id=org and d.id=identity;
  update public.commercial_document_versions v set quote_details=details
    where v.organization_id=org and v.document_id=identity and v.request_id=request;
  return identity;
end;
$$;

create view public.studio_quote_listing with (security_invoker=true) as
select d.id,d.organization_id,d.title,d.contact_id,d.quote_asset_id,d.current_version,d.created_at,
  d.quote_sent_at,d.quote_decided_at,d.quote_expires_at,
  case when d.quote_decision is not null then d.quote_decision
    when d.quote_expires_at<=statement_timestamp() then 'expired'
    when d.quote_sent_at is not null then 'sent' else 'draft' end as status,
  v.snapshot->>'client_name' as client_name, v.snapshot->>'expires_on' as expires_on,
  (v.snapshot->>'amount_cents')::integer as total_cents, v.quote_details
from public.commercial_documents d join public.commercial_document_versions v
  on v.organization_id=d.organization_id and v.document_id=d.id and v.version=d.current_version
where d.quote_asset_id is not null;
revoke all on public.studio_quote_listing from public,anon,authenticated;
grant select on public.studio_quote_listing to authenticated;

create function public.issue_studio_quote_link(org uuid, document uuid, expected integer, require_phone boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare quote public.commercial_documents; secret text; phone text; digits text; stamp timestamptz;
begin
  perform saints_private.quote_studio(org);
  select * into quote from public.commercial_documents d where d.organization_id=org and d.id=document and d.quote_asset_id is not null for update;
  if not found then raise sqlstate 'P0002'; end if;
  stamp := clock_timestamp();
  if quote.current_version is distinct from expected or quote.quote_decision is not null or quote.quote_expires_at<=stamp then raise sqlstate '40001'; end if;
  select btrim(c.phone) into phone from public.commercial_contacts c where c.organization_id=org and c.id=quote.contact_id;
  digits := regexp_replace(coalesce(phone,''),'[^0-9]','','g');
  if require_phone and not ((left(coalesce(phone,''),1)='+' and digits ~ '^[1-9][0-9]{7,14}$')
    or (left(coalesce(phone,''),1)<>'+' and digits ~ '^(55)?[0-9]{10,11}$')) then raise sqlstate 'P0422'; end if;
  secret := replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
  insert into saints_private.commercial_quote_links(token_hash,organization_id,document_id,version)
    values(sha256(convert_to(secret,'UTF8')),org,document,expected);
  if quote.quote_sent_at is null then
    update public.commercial_documents set quote_sent_at=stamp where organization_id=org and id=document;
  end if;
  return jsonb_build_object('token',secret,'phone',phone);
end;
$$;

create function saints_private.admit_studio_quote_link(token text) returns saints_private.commercial_quote_links
language plpgsql set search_path = '' as $$
declare link saints_private.commercial_quote_links; stamp timestamptz := clock_timestamp();
begin
  if token is null or token !~ '^[a-f0-9]{64}$' then return null; end if;
  select * into link from saints_private.commercial_quote_links l where l.token_hash=sha256(convert_to(token,'UTF8')) for update;
  if not found then return null; end if;
  if link.rate_since > stamp-interval '1 minute' and link.rate_count>=60 then raise sqlstate 'P0429'; end if;
  update saints_private.commercial_quote_links l set
    rate_since=case when link.rate_since<=stamp-interval '1 minute' then stamp else link.rate_since end,
    rate_count=case when link.rate_since<=stamp-interval '1 minute' then 1 else link.rate_count+1 end
    where l.token_hash=link.token_hash;
  return link;
end;
$$;
revoke all on function saints_private.admit_studio_quote_link(text) from public,anon,authenticated;

create function public.read_studio_quote_link(token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare link saints_private.commercial_quote_links := saints_private.admit_studio_quote_link(token); result jsonb;
begin
  if link.token_hash is null then return null; end if;
  select jsonb_build_object('studio',q.quote_details->'studio','vehicle',q.quote_details->'vehicle',
    'lines',(select jsonb_agg(item - 'service' order by ord)
      from jsonb_array_elements(q.quote_details->'lines') with ordinality as items(item,ord)),
    'total_cents',q.total_cents,'expires_on',q.expires_on,'status',q.status) into result
  from public.studio_quote_listing q where q.organization_id=link.organization_id and q.id=link.document_id
    and q.current_version=link.version and q.quote_sent_at is not null;
  return result;
end;
$$;

create function public.decide_studio_quote_link(token text, decision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare link saints_private.commercial_quote_links; quote public.commercial_documents; stamp timestamptz;
begin
  if decision is null or decision not in ('approved','declined') then raise sqlstate '23514'; end if;
  link := saints_private.admit_studio_quote_link(token);
  if link.token_hash is null then return jsonb_build_object('error','not_found'); end if;
  select * into quote from public.commercial_documents d where d.organization_id=link.organization_id and d.id=link.document_id
    and d.current_version=link.version and d.quote_sent_at is not null for update;
  if not found then return jsonb_build_object('error','not_found'); end if;
  stamp := clock_timestamp();
  if quote.quote_decision is not null then return jsonb_build_object('error','quote_decided','status',quote.quote_decision); end if;
  if quote.quote_expires_at<=stamp then return jsonb_build_object('error','quote_expired','status','expired'); end if;
  update public.commercial_documents d set quote_decision=decision,quote_decided_at=stamp,
    approved_version=case when decision='approved' then link.version end where d.organization_id=link.organization_id and d.id=link.document_id;
  return jsonb_build_object('status',decision);
end;
$$;

revoke all on function public.save_studio_quote(uuid,uuid,integer,uuid,uuid,uuid,text,date,jsonb),
  public.issue_studio_quote_link(uuid,uuid,integer,boolean),public.read_studio_quote_link(text),public.decide_studio_quote_link(text,text) from public,anon,authenticated;
grant execute on function public.save_studio_quote(uuid,uuid,integer,uuid,uuid,uuid,text,date,jsonb),
  public.issue_studio_quote_link(uuid,uuid,integer,boolean) to authenticated;
grant execute on function public.read_studio_quote_link(text),public.decide_studio_quote_link(text,text) to anon,authenticated;
