create table public.customer_assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  contact_id uuid not null,
  kind text not null default 'vehicle' check (kind = 'vehicle'),
  identifier text not null check (identifier ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  brand text not null check (char_length(brand) <= 60 and btrim(brand) <> ''),
  model text not null check (char_length(model) <= 80 and btrim(model) <> ''),
  color text not null default '' check (char_length(color) <= 40),
  year smallint check (year between 1886 and 9999),
  notes text not null default '' check (char_length(notes) <= 1000),
  foreign key (organization_id, contact_id)
    references public.commercial_contacts (organization_id, id) on delete cascade,
  constraint customer_assets_identifier_unique unique (organization_id, kind, identifier)
);
create index customer_assets_contact_list on public.customer_assets (organization_id, contact_id, identifier, id);

alter table public.customer_assets enable row level security;
revoke all on public.customer_assets from public, anon, authenticated;
grant select on public.customer_assets to authenticated;
grant insert (organization_id, contact_id, identifier, brand, model, color, year, notes)
  on public.customer_assets to authenticated;

create policy read_customer_assets on public.customer_assets for select to authenticated
  using (exists (
    select 1 from public.organization_members m join public.organizations o on o.id = m.organization_id
    where m.organization_id = customer_assets.organization_id and m.user_id = (select auth.uid())
      and o.segment = 'estetica_automotiva'
  ));
create policy link_customer_asset on public.customer_assets for insert to authenticated
  with check (exists (
    select 1 from public.organization_members m join public.organizations o on o.id = m.organization_id
    join public.commercial_contacts c on c.organization_id = m.organization_id and c.id = customer_assets.contact_id
    where m.organization_id = customer_assets.organization_id and m.user_id = (select auth.uid())
      and m.role in ('owner', 'member') and o.segment = 'estetica_automotiva' and c.archived_at is null
  ));

create index commercial_contact_phone_digits on public.commercial_contacts
  (organization_id, (regexp_replace(phone, '[^0-9]', '', 'g')));
create index commercial_contact_name_terms on public.commercial_contacts using gin
  (to_tsvector('simple'::regconfig, name));

create function public.search_vehicle_contacts(
  org uuid, term text, include_archived boolean, only_favorites boolean,
  only_customers boolean, company uuid, page_offset integer, row_limit integer default 26
) returns table (
  id uuid, name text, email text, phone text, company_id uuid, customer_at timestamptz,
  archived_at timestamptz, favorite boolean, notes text
)
language sql stable security invoker set search_path = '' as $$
  with needle as (
    select
      regexp_replace(term, '[^0-9]', '', 'g') as digits,
      upper(regexp_replace(term, '[[:space:]-]', '', 'g')) as plate,
      to_tsquery('simple'::regconfig, string_agg(quote_literal(token[1]) || ':*', ' & ')) as words
    from regexp_matches(coalesce(term, ''), '[[:alnum:]]+', 'g') as token
    where length(term) <= 80
  )
  select c.id, c.name, c.email, c.phone, c.company_id, c.customer_at, c.archived_at, c.favorite, c.notes
  from public.commercial_contacts c cross join needle n
  where c.organization_id = org and length(term) between 1 and 80
    and exists (select 1 from public.organizations o where o.id = org and o.segment = 'estetica_automotiva')
    and (c.archived_at is not null) = include_archived
    and (not only_favorites or c.favorite)
    and (not only_customers or c.customer_at is not null)
    and (company is null or c.company_id = company)
    and (
      to_tsvector('simple'::regconfig, c.name) @@ n.words
      or (term ~ '^[+0-9().[:space:]-]+$' and length(n.digits) between 8 and 15 and
        regexp_replace(c.phone, '[^0-9]', '', 'g') in (
          n.digits,
          case when length(n.digits) in (10,11) then '55' || n.digits
               when length(n.digits) in (12,13) and left(n.digits,2) = '55' then substr(n.digits,3) end
        ))
      or exists (
        select 1 from public.customer_assets a
        where a.organization_id = org and a.kind = 'vehicle' and a.identifier = n.plate and a.contact_id = c.id
      )
    )
  order by c.name, c.id
  offset greatest(0,least(page_offset,12475))
  limit greatest(1,least(row_limit,1001));
$$;
revoke all on function public.search_vehicle_contacts(uuid,text,boolean,boolean,boolean,uuid,integer,integer)
  from public, anon, authenticated;
grant execute on function public.search_vehicle_contacts(uuid,text,boolean,boolean,boolean,uuid,integer,integer) to authenticated;
