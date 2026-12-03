create table public.commercial_companies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  website text not null default '' check (website = '' or website ~* '^https?://[^[:space:]]{1,292}$'),
  unique (organization_id,id)
);
create unique index commercial_company_name on public.commercial_companies(organization_id,lower(btrim(name)));

create table public.commercial_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 90),
  email text not null default '' check (email = '' or (length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  phone text not null default '' check (length(phone) <= 40),
  company_id uuid,
  customer_at timestamptz,
  favorite boolean not null default false,
  archived_at timestamptz,
  notes text not null default '' check (length(notes) <= 2000),
  unique (organization_id,id),
  foreign key (organization_id,company_id) references public.commercial_companies(organization_id,id)
);
create unique index commercial_contact_email on public.commercial_contacts(organization_id,lower(btrim(email))) where email <> '';
create index commercial_contact_company on public.commercial_contacts(organization_id,company_id,name,id);
create index commercial_contact_list on public.commercial_contacts(organization_id,name,id);

create function saints_private.commercial_tags_valid(tags text[]) returns boolean
language sql immutable set search_path = '' as $$
  select cardinality(tags) <= 8 and not exists(select from unnest(tags) tag where tag is null or length(btrim(tag)) not between 1 and 32)
$$;
revoke all on function saints_private.commercial_tags_valid(text[]) from public, anon, authenticated;
grant execute on function saints_private.commercial_tags_valid(text[]) to authenticated;

create table public.commercial_leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  request_id uuid not null default gen_random_uuid(),
  request_hash text check (request_hash ~ '^[a-f0-9]{64}$'),
  name text not null check (char_length(btrim(name)) between 1 and 90),
  email text not null default '' check (email = '' or (length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  company text not null default '' check (length(company) <= 120),
  phone text not null default '' check (length(phone) <= 40),
  source text not null default '' check (length(source) <= 80),
  segment text not null default '' check (length(segment) <= 80),
  location text not null default '' check (length(location) <= 120),
  list_name text not null default '' check (length(list_name) <= 80),
  website text not null default '' check (website = '' or website ~* '^https?://[^[:space:]]{1,292}$'),
  linkedin text not null default '' check (linkedin = '' or linkedin ~* '^https?://[^[:space:]]{1,292}$'),
  presence text not null default 'inconclusive' check (presence in ('found','not_found_at_source','inconclusive')),
  evidence_source text not null default '' check (length(evidence_source) <= 180),
  consulted_on date check (consulted_on between date '1900-01-01' and date '9999-12-31'),
  tags text[] not null default '{}' check (saints_private.commercial_tags_valid(tags)),
  status text not null default 'new' check (status in ('new','qualifying','contacted','qualified','disqualified')),
  owner_id uuid,
  next_contact date check (next_contact between date '1900-01-01' and date '9999-12-31'),
  next_action text not null default '' check (length(next_action) <= 140),
  notes text not null default '' check (length(notes) <= 2000),
  score_inputs jsonb not null default '{"fit":false,"need":false,"information":false,"relationship":false,"interest":false}',
  favorite boolean not null default false,
  archived_at timestamptz,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  unique (organization_id,request_id),
  foreign key (organization_id,owner_id) references public.organization_members(organization_id,user_id) on delete set null (owner_id),
  check (presence = 'inconclusive' or (btrim(evidence_source) <> '' and consulted_on is not null)),
  check ((presence <> 'found' or website <> '') and (presence <> 'not_found_at_source' or website = '')),
  check (jsonb_typeof(score_inputs) = 'object' and score_inputs - array['fit','need','information','relationship','interest'] = '{}'::jsonb
    and not jsonb_path_exists(score_inputs,'strict $.* ? (@.type() != "boolean")'))
);
create unique index commercial_lead_email on public.commercial_leads(organization_id,lower(btrim(email))) where email <> '';
create unique index commercial_lead_name_company on public.commercial_leads(organization_id,lower(btrim(name)),lower(btrim(company))) where email = '';
create index commercial_lead_list on public.commercial_leads(organization_id,created_at desc,id);
create index commercial_lead_filter on public.commercial_leads(organization_id,status,created_at desc,id);
create index commercial_lead_due on public.commercial_leads(organization_id,next_contact,id) where archived_at is null;
create index commercial_lead_assigned on public.commercial_leads(organization_id,owner_id,created_at desc,id) where archived_at is null;
create index commercial_lead_tags on public.commercial_leads using gin(tags);
create trigger commercial_lead_revision before update on public.commercial_leads for each row execute function saints_private.bump_crm_revision();

alter table public.crm_opportunities
  add column lead_id uuid,
  add column contact_id uuid,
  add column amount_cents integer check (amount_cents between 0 and 999999999),
  add column owner_id uuid,
  add column expected_close date check (expected_close between date '1900-01-01' and date '9999-12-31'),
  add column loss_reason text not null default '' check (length(loss_reason) <= 240),
  add column notes text not null default '' check (length(notes) <= 2000),
  add column next_action text not null default '' check (length(next_action) <= 140),
  add column archived_at timestamptz,
  add column favorite boolean not null default false,
  add column tags text[] not null default '{}' check (saints_private.commercial_tags_valid(tags)),
  add column custom_fields jsonb not null default '{}' check (jsonb_typeof(custom_fields) = 'object' and octet_length(custom_fields::text) <= 4096),
  add foreign key (organization_id,lead_id) references public.commercial_leads(organization_id,id),
  add foreign key (organization_id,contact_id) references public.commercial_contacts(organization_id,id),
  add foreign key (organization_id,owner_id) references public.organization_members(organization_id,user_id) on delete set null (owner_id),
  add unique (organization_id,lead_id);
create index commercial_deals_contact on public.crm_opportunities(organization_id,contact_id,updated_at desc,id);
create index commercial_deals_stage on public.crm_opportunities(organization_id,crm_id,stage,updated_at desc,id);
create index commercial_deals_close on public.crm_opportunities(organization_id,expected_close,id) where archived_at is null;
create index commercial_deals_assigned on public.crm_opportunities(organization_id,owner_id,updated_at desc,id) where archived_at is null;
create index commercial_deals_due on public.crm_opportunities(organization_id,next_contact,id) where archived_at is null and outcome='open';
grant insert (contact_id,amount_cents,owner_id,expected_close,loss_reason,notes,next_action,archived_at,favorite,tags,custom_fields) on public.crm_opportunities to authenticated;
grant update (contact_id,amount_cents,owner_id,expected_close,loss_reason,notes,next_action,archived_at,favorite,tags,custom_fields) on public.crm_opportunities to authenticated;

create function saints_private.commercial_deal_configuration() returns trigger
language plpgsql set search_path = '' as $$
declare definition jsonb;
begin
  if new.custom_fields = '{}'::jsonb and new.stage is not distinct from old.stage then return new; end if;
  select configuration into definition from public.crm_configurations where organization_id=new.organization_id and id=new.crm_id for share;
  if not (definition->'stages' ? new.stage) or exists (
    select from jsonb_each(new.custom_fields) field where not (definition->'fields' ? field.key)
      or jsonb_typeof(field.value) <> 'string' or length(field.value #>> '{}') > 250
  ) then raise exception 'Invalid configuration field or stage' using errcode='23514'; end if;
  return new;
end;
$$;
revoke all on function saints_private.commercial_deal_configuration() from public,anon,authenticated;
create trigger commercial_deal_configuration before insert or update of stage,custom_fields on public.crm_opportunities
  for each row execute function saints_private.commercial_deal_configuration();

create function saints_private.commercial_preserve_configuration() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select from public.crm_opportunities d where d.organization_id=old.organization_id and d.crm_id=old.id
    and (not (new.configuration->'stages' ? d.stage) or exists (select from jsonb_object_keys(d.custom_fields) key where not (new.configuration->'fields' ? key))))
  then raise exception 'Configuration is in use' using errcode='23514'; end if;
  return new;
end;
$$;
revoke all on function saints_private.commercial_preserve_configuration() from public,anon,authenticated;
create trigger commercial_preserve_configuration before update of configuration on public.crm_configurations
  for each row when (old.configuration is distinct from new.configuration) execute function saints_private.commercial_preserve_configuration();

create table public.commercial_views (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  settings jsonb not null check (jsonb_typeof(settings) = 'object' and octet_length(settings::text) <= 2048),
  unique(organization_id,user_id,name)
);

create table public.commercial_score_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  fit smallint not null check (fit between 0 and 100),
  need smallint not null check (need between 0 and 100),
  information smallint not null check (information between 0 and 100),
  relationship smallint not null check (relationship between 0 and 100),
  interest smallint not null check (interest between 0 and 100),
  check(fit + need + information + relationship + interest > 0)
);

create table public.commercial_activities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  lead_id uuid,
  opportunity_id uuid,
  contact_id uuid,
  kind text not null check (kind in ('lead_created','lead_status','lead_follow_up','deal_created','stage_changed','deal_archived','deal_restored','customer_created','contact_updated','note','response','proposal_approved','proposal_version')),
  detail text not null default '' check (length(detail) <= 500),
  created_at timestamptz not null default now(),
  check (num_nonnulls(lead_id, opportunity_id, contact_id) >= 1),
  foreign key (organization_id,lead_id) references public.commercial_leads(organization_id,id) on delete cascade,
  foreign key (organization_id,contact_id) references public.commercial_contacts(organization_id,id) on delete cascade
);
alter table public.crm_opportunities add unique (organization_id,id);
alter table public.commercial_activities add foreign key (organization_id,opportunity_id) references public.crm_opportunities(organization_id,id) on delete cascade;
create index commercial_activity_list on public.commercial_activities(organization_id,created_at desc,id);
create index commercial_activity_lead on public.commercial_activities(organization_id,lead_id,created_at desc,id);
create index commercial_activity_contact on public.commercial_activities(organization_id,contact_id,created_at desc,id);
create index commercial_activity_deal on public.commercial_activities(organization_id,opportunity_id,created_at desc,id);

create table public.commercial_document_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 90),
  kind text not null check (kind in ('proposal','quote','report','contract','document')),
  scope text not null check (length(scope) <= 1500),
  items text not null check (length(items) <= 1500),
  terms text not null check (length(terms) <= 1000),
  unique (organization_id,name)
);

create table public.commercial_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  opportunity_id uuid,
  contact_id uuid,
  request_id uuid not null,
  kind text not null check (kind in ('proposal','quote','report','contract','document')),
  title text not null check (length(btrim(title)) between 1 and 120),
  current_version integer not null default 1 check (current_version > 0),
  approved_version integer check (approved_version > 0 and approved_version <= current_version),
  created_at timestamptz not null default now(),
  unique (organization_id,id),
  unique (organization_id,request_id),
  foreign key (organization_id,opportunity_id) references public.crm_opportunities(organization_id,id) on delete cascade,
  foreign key (organization_id,contact_id) references public.commercial_contacts(organization_id,id)
);
create index commercial_document_list on public.commercial_documents(organization_id,created_at desc,id);
create index commercial_document_deal on public.commercial_documents(organization_id,opportunity_id,created_at desc,id);
create index commercial_document_contact on public.commercial_documents(organization_id,contact_id,created_at desc,id);

create function saints_private.commercial_preserve_funnel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select from public.organizations where id=old.organization_id) and exists (
    select from public.crm_opportunities deal where deal.organization_id=old.organization_id and deal.crm_id=old.id
      and (deal.lead_id is not null or deal.contact_id is not null or exists (
        select from public.commercial_documents document where document.organization_id=deal.organization_id and document.opportunity_id=deal.id
      ))
  ) then raise exception 'Archive commercial records before removing the funnel' using errcode='23514'; end if;
  return old;
end;
$$;
revoke all on function saints_private.commercial_preserve_funnel() from public,anon,authenticated;
create trigger commercial_preserve_funnel before delete on public.crm_configurations
  for each row execute function saints_private.commercial_preserve_funnel();

create table public.commercial_document_versions (
  organization_id uuid not null,
  document_id uuid not null,
  version integer not null check (version > 0),
  request_id uuid not null,
  actor_id uuid references auth.users(id) on delete set null,
  request_hash bytea not null check (octet_length(request_hash)=32),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 24000),
  created_at timestamptz not null default now(),
  primary key (document_id,version),
  unique (organization_id,document_id,request_id),
  foreign key (organization_id,document_id) references public.commercial_documents(organization_id,id) on delete cascade
);

do $$
declare relation text;
begin
  foreach relation in array array['commercial_companies','commercial_contacts','commercial_leads','commercial_views','commercial_score_settings','commercial_activities','commercial_document_templates','commercial_documents','commercial_document_versions'] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on public.%I from public, anon, authenticated', relation);
    execute format('grant select on public.%I to authenticated', relation);
    execute format('create policy commercial_read on public.%I for select to authenticated using (exists (select from public.organization_members m where m.organization_id=%I.organization_id and m.user_id=(select auth.uid()))%s)',relation,relation,case when relation='commercial_views' then ' and user_id=(select auth.uid())' else '' end);
  end loop;
  foreach relation in array array['commercial_companies','commercial_contacts','commercial_leads','commercial_views','commercial_score_settings','commercial_document_templates'] loop
    execute format('create policy commercial_write on public.%I for all to authenticated using (exists (select from public.organization_members m where m.organization_id=%I.organization_id and m.user_id=(select auth.uid()) and m.role in (%s))%s) with check (exists (select from public.organization_members m where m.organization_id=%I.organization_id and m.user_id=(select auth.uid()) and m.role in (%s))%s)',
      relation,relation,case when relation='commercial_score_settings' then '''owner'',''admin''' else '''owner'',''admin'',''member''' end,case when relation='commercial_views' then ' and user_id=(select auth.uid())' else '' end,
      relation,case when relation='commercial_score_settings' then '''owner'',''admin''' else '''owner'',''admin'',''member''' end,case when relation='commercial_views' then ' and user_id=(select auth.uid())' else '' end);
  end loop;
end;
$$;
grant insert (organization_id,name,website), update (name,website) on public.commercial_companies to authenticated;
grant insert (organization_id,name,email,phone,company_id,favorite,notes), update (name,email,phone,company_id,favorite,archived_at,notes) on public.commercial_contacts to authenticated;
grant insert (organization_id,request_id,request_hash,name,email,company,phone,source,segment,location,list_name,website,linkedin,presence,evidence_source,consulted_on,tags,status,owner_id,next_contact,next_action,notes,score_inputs,favorite),
  update (name,email,company,phone,source,segment,location,list_name,website,linkedin,presence,evidence_source,consulted_on,tags,status,owner_id,next_contact,next_action,notes,score_inputs,favorite,archived_at) on public.commercial_leads to authenticated;
grant insert (organization_id,name,settings),update(settings),delete on public.commercial_views to authenticated;
grant insert (organization_id,fit,need,information,relationship,interest),update (fit,need,information,relationship,interest) on public.commercial_score_settings to authenticated;
grant insert (organization_id,name,kind,scope,items,terms),update (name,kind,scope,items,terms) on public.commercial_document_templates to authenticated;

create function saints_private.commercial_writer(org uuid) returns uuid
language plpgsql stable security invoker set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or not exists (select from public.organization_members m where m.organization_id=org and m.user_id=actor and m.role in ('owner','admin','member'))
  then raise exception 'Workspace write required' using errcode='42501'; end if;
  return actor;
end;
$$;
revoke all on function saints_private.commercial_writer(uuid) from public,anon,authenticated;

create function saints_private.log_commercial_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare event text; message text := '';
begin
  if tg_table_name = 'commercial_leads' then
    if tg_op = 'INSERT' then
      insert into public.commercial_activities (organization_id,actor_id,lead_id,kind) values(new.organization_id,auth.uid(),new.id,'lead_created');
    else
      if new.status is distinct from old.status then
        insert into public.commercial_activities (organization_id,actor_id,lead_id,kind,detail) values(new.organization_id,auth.uid(),new.id,'lead_status',old.status || ' → ' || new.status);
      end if;
      if new.next_contact is distinct from old.next_contact or new.next_action is distinct from old.next_action then
        insert into public.commercial_activities (organization_id,actor_id,lead_id,kind,detail)
          values(new.organization_id,auth.uid(),new.id,'lead_follow_up',concat_ws(' · ',nullif(new.next_action,''),new.next_contact::text));
      end if;
    end if;
  elsif tg_table_name = 'commercial_contacts' then
    if new is distinct from old then insert into public.commercial_activities (organization_id,actor_id,contact_id,kind) values(new.organization_id,auth.uid(),new.id,'contact_updated'); end if;
  else
    if tg_op = 'INSERT' then event := 'deal_created'; message := new.stage;
    elsif new.stage is distinct from old.stage then event := 'stage_changed'; message := old.stage || ' → ' || new.stage;
    elsif new.archived_at is distinct from old.archived_at then event := case when new.archived_at is null then 'deal_restored' else 'deal_archived' end;
    end if;
    if event is not null then insert into public.commercial_activities (organization_id,actor_id,lead_id,opportunity_id,contact_id,kind,detail) values(new.organization_id,auth.uid(),new.lead_id,new.id,new.contact_id,event,message); end if;
  end if;
  return new;
end;
$$;
revoke all on function saints_private.log_commercial_change() from public,anon,authenticated;
create trigger commercial_lead_history after insert or update on public.commercial_leads for each row execute function saints_private.log_commercial_change();
create trigger commercial_deal_history after insert or update on public.crm_opportunities for each row execute function saints_private.log_commercial_change();
create trigger commercial_contact_history after update on public.commercial_contacts for each row execute function saints_private.log_commercial_change();

create function public.convert_commercial_lead(org uuid, lead uuid, funnel uuid, target_stage text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := saints_private.commercial_writer(org); source public.commercial_leads; company uuid; contact uuid; deal uuid;
begin
  select * into source from public.commercial_leads where organization_id=org and id=lead for update;
  if not found then raise exception 'Lead unavailable' using errcode='P0002'; end if;
  select id into deal from public.crm_opportunities where organization_id=org and lead_id=lead;
  if found then return deal; end if;
  if source.archived_at is not null or source.status='disqualified' then raise exception 'Inactive lead' using errcode='23514'; end if;
  if btrim(source.company) <> '' then
    insert into public.commercial_companies(organization_id,name,website) values(org,source.company,source.website) on conflict do nothing returning id into company;
    if company is null then select id into company from public.commercial_companies where organization_id=org and lower(btrim(name))=lower(btrim(source.company)); end if;
  end if;
  if source.email <> '' then
    select id into contact from public.commercial_contacts where organization_id=org and lower(btrim(email))=lower(btrim(source.email));
  end if;
  if contact is null then
    insert into public.commercial_contacts(organization_id,name,email,phone,company_id) values(org,source.name,source.email,source.phone,company) on conflict do nothing returning id into contact;
    if contact is null then select id into contact from public.commercial_contacts where organization_id=org and lower(btrim(email))=lower(btrim(source.email)); end if;
  end if;
  insert into public.crm_opportunities(organization_id,crm_id,title,contact,stage,next_contact,lead_id,contact_id,owner_id,tags,next_action)
    values(org,funnel,left('Negociação · ' || source.name,90),source.name,target_stage,source.next_contact,lead,contact,coalesce(source.owner_id,actor),source.tags,source.next_action)
    returning id into deal;
  return deal;
end;
$$;

create function public.record_commercial_activity(org uuid, resource_kind text, resource uuid, action text, note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := saints_private.commercial_writer(org); entry uuid;
begin
  if action not in ('note','response') or length(btrim(note)) not between 1 and 500 then raise exception 'Invalid activity' using errcode='23514'; end if;
  if resource_kind='lead' then
    insert into public.commercial_activities(organization_id,actor_id,lead_id,kind,detail)
      select org,actor,id,action,note from public.commercial_leads where organization_id=org and id=resource returning id into entry;
  elsif resource_kind='contact' then
    insert into public.commercial_activities(organization_id,actor_id,contact_id,kind,detail)
      select org,actor,id,action,note from public.commercial_contacts where organization_id=org and id=resource returning id into entry;
  elsif resource_kind='deal' then
    insert into public.commercial_activities(organization_id,actor_id,opportunity_id,lead_id,contact_id,kind,detail)
      select org,actor,id,lead_id,contact_id,action,note from public.crm_opportunities where organization_id=org and id=resource returning id into entry;
  end if;
  if entry is null then raise exception 'Resource unavailable' using errcode='P0002'; end if;
  return entry;
end;
$$;

create function public.save_commercial_document(org uuid, document uuid, deal uuid, contact uuid, document_kind text, content jsonb, expected integer, request uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := saints_private.commercial_writer(org); record public.commercial_documents; identity uuid; next_version integer; linked_contact uuid; linked_name text; fingerprint bytea; previous_hash bytea;
begin
  if content is null or jsonb_typeof(content) <> 'object' or octet_length(content::text) > 24000
    or coalesce(length(btrim(content->>'title')),0) not between 1 and 120
    or not (content ?& array['title','scope','items','terms','brand','amount_cents','discount_cents','expires_on'])
    or content - array['title','scope','items','terms','brand','client_name','amount_cents','discount_cents','expires_on','logo'] <> '{}'::jsonb
    or exists (select from jsonb_each(content) field where field.key in ('title','scope','items','terms','brand','client_name','logo') and jsonb_typeof(field.value)<>'string')
    or length(content->>'scope')>1500 or length(content->>'items')>1500 or length(content->>'terms')>1000
    or length(content->>'brand')>120 or length(content->>'client_name')>120 or length(content->>'logo')>12000
    or (coalesce(content->>'logo','') <> '' and (content->>'logo') !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$')
    or (content->>'expires_on' is not null and ((content->>'expires_on') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (content->>'expires_on')::date not between date '1900-01-01' and date '9999-12-31'))
    or jsonb_typeof(content->'amount_cents')<>'number' or jsonb_typeof(content->'discount_cents')<>'number'
    or (content->>'amount_cents') !~ '^[0-9]{1,9}$' or (content->>'discount_cents') !~ '^[0-9]{1,9}$'
  then raise exception 'Invalid document' using errcode='23514'; end if;
  if (content->>'discount_cents')::integer>(content->>'amount_cents')::integer then raise exception 'Invalid discount' using errcode='23514'; end if;
  fingerprint := sha256(convert_to(jsonb_build_array(actor,request,document,deal,contact,document_kind,content,expected)::text,'UTF8'));
  if document is null then
    if deal is not null then
      select contact_id into linked_contact from public.crm_opportunities where organization_id=org and id=deal;
      if not found or (contact is not null and contact is distinct from linked_contact) then raise exception 'Deal unavailable' using errcode='P0002'; end if;
    else linked_contact := contact;
    end if;
    insert into public.commercial_documents(organization_id,request_id,opportunity_id,contact_id,kind,title)
      values(org,request,deal,linked_contact,document_kind,btrim(content->>'title')) on conflict (organization_id,request_id) do nothing returning id into identity;
    if identity is null then
      select id into identity from public.commercial_documents where organization_id=org and request_id=request;
      select request_hash into previous_hash from public.commercial_document_versions where organization_id=org and document_id=identity and request_id=request;
      if previous_hash is distinct from fingerprint then raise exception 'Request already recorded' using errcode='23505'; end if;
      return identity;
    end if;
    next_version := 1;
  else
    select * into record from public.commercial_documents where organization_id=org and id=document for update;
    if not found then raise exception 'Document unavailable' using errcode='P0002'; end if;
    select request_hash into previous_hash from public.commercial_document_versions where organization_id=org and document_id=document and request_id=request;
    if found then
      if previous_hash is distinct from fingerprint then raise exception 'Request already recorded' using errcode='23505'; end if;
      return document;
    end if;
    if record.current_version is distinct from expected then raise exception 'Stale document' using errcode='40001'; end if;
    identity := record.id; deal := record.opportunity_id; linked_contact := record.contact_id; next_version := record.current_version+1;
    update public.commercial_documents set current_version=next_version,title=btrim(content->>'title') where id=identity;
  end if;
  if linked_contact is not null then
    select name into linked_name from public.commercial_contacts where organization_id=org and id=linked_contact;
    content := jsonb_set(content,'{client_name}',to_jsonb(linked_name));
  end if;
  insert into public.commercial_document_versions(organization_id,document_id,version,request_id,actor_id,request_hash,snapshot)
    values(org,identity,next_version,request,actor,fingerprint,content);
  if deal is not null or linked_contact is not null then
    insert into public.commercial_activities(organization_id,actor_id,opportunity_id,contact_id,kind,detail)
      values(org,actor,deal,linked_contact,'proposal_version','Versão ' || next_version);
  end if;
  return identity;
end;
$$;

create function public.approve_commercial_proposal(org uuid, document uuid, expected integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := saints_private.commercial_writer(org); record public.commercial_documents; deal public.crm_opportunities; customer uuid; changed integer;
begin
  select * into record from public.commercial_documents where organization_id=org and id=document for update;
  if not found then raise exception 'Document unavailable' using errcode='P0002'; end if;
  if record.kind not in ('proposal','quote') or record.opportunity_id is null or record.contact_id is null then raise exception 'Proposal needs linked contact and deal' using errcode='23514'; end if;
  if record.approved_version=expected then return record.contact_id; end if;
  if record.current_version is distinct from expected then raise exception 'Stale proposal' using errcode='40001'; end if;
  select * into deal from public.crm_opportunities where organization_id=org and id=record.opportunity_id for update;
  if not found or deal.contact_id is distinct from record.contact_id or deal.outcome='lost' or deal.archived_at is not null then raise exception 'Deal unavailable' using errcode='23514'; end if;
  customer := deal.contact_id;
  update public.commercial_documents set approved_version=expected where id=document;
  update public.commercial_contacts set customer_at=now() where organization_id=org and id=customer and customer_at is null;
  get diagnostics changed = row_count;
  if deal.outcome='open' then
    perform public.record_crm_follow_up(org,deal.crm_id,deal.id,gen_random_uuid(),deal.revision,'won',null,'Proposta aprovada');
    if deal.stage <> 'Fechado' and exists (select from public.crm_configurations where id=deal.crm_id and organization_id=org and configuration->'stages' ? 'Fechado') then
      update public.crm_opportunities set stage='Fechado' where organization_id=org and id=deal.id;
    end if;
  end if;
  insert into public.commercial_activities(organization_id,actor_id,lead_id,opportunity_id,contact_id,kind,detail)
    values(org,actor,deal.lead_id,deal.id,customer,'proposal_approved','Versão ' || expected);
  if changed = 1 then
    insert into public.commercial_activities(organization_id,actor_id,lead_id,opportunity_id,contact_id,kind)
      values(org,actor,deal.lead_id,deal.id,customer,'customer_created');
  end if;
  return customer;
end;
$$;

revoke all on function public.convert_commercial_lead(uuid,uuid,uuid,text),public.record_commercial_activity(uuid,text,uuid,text,text),public.save_commercial_document(uuid,uuid,uuid,uuid,text,jsonb,integer,uuid),public.approve_commercial_proposal(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.convert_commercial_lead(uuid,uuid,uuid,text),public.record_commercial_activity(uuid,text,uuid,text,text),public.save_commercial_document(uuid,uuid,uuid,uuid,text,jsonb,integer,uuid),public.approve_commercial_proposal(uuid,uuid,integer) to authenticated;

create function public.commercial_members(org uuid) returns table(id uuid,label text)
language sql stable security definer set search_path = '' as $$
  select m.user_id,coalesce(w.display_name,case when m.user_id=auth.uid() then 'Você' else 'Integrante ' || left(m.user_id::text,8) end)
  from public.organization_members m left join public.personal_workspaces w on w.owner_id=m.user_id
  where m.organization_id=org and m.role <> 'viewer' and exists (
    select from public.organization_members access where access.organization_id=org and access.user_id=auth.uid())
  order by 2,1 limit 200
$$;

create function public.create_commercial_contact(org uuid, person_name text, address text, telephone text, business text, as_customer boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := saints_private.commercial_writer(org); company uuid; contact uuid; activated integer;
begin
  if btrim(business) <> '' then
    insert into public.commercial_companies(organization_id,name) values(org,btrim(business)) on conflict do nothing returning id into company;
    if company is null then select id into company from public.commercial_companies where organization_id=org and lower(btrim(name))=lower(btrim(business)); end if;
  end if;
  insert into public.commercial_contacts(organization_id,name,email,phone,company_id)
    values(org,btrim(person_name),lower(btrim(address)),btrim(telephone),company) on conflict do nothing returning id into contact;
  if contact is null then
    select id into contact from public.commercial_contacts where organization_id=org and lower(btrim(email))=lower(btrim(address));
    if contact is null then raise exception 'Contact conflict' using errcode='23505'; end if;
  end if;
  if as_customer then
    update public.commercial_contacts set customer_at=now() where organization_id=org and id=contact and customer_at is null;
    get diagnostics activated = row_count;
    if activated = 1 then insert into public.commercial_activities(organization_id,actor_id,contact_id,kind) values(org,actor,contact,'customer_created'); end if;
  end if;
  return contact;
end;
$$;

create function public.import_commercial_leads(org uuid, rows jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare written integer;
begin
  if rows is null or jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) not between 1 and 100 or octet_length(rows::text)>225280 then
    raise exception 'Invalid import batch' using errcode='23514';
  end if;
  insert into public.commercial_leads(organization_id,name,email,company,phone,source,segment,location,website,linkedin,tags)
    select org,btrim(name),lower(btrim(email)),btrim(company),btrim(phone),btrim(source),btrim(segment),btrim(location),btrim(website),btrim(linkedin),tags
    from jsonb_to_recordset(rows) as r(name text,email text,company text,phone text,source text,segment text,location text,website text,linkedin text,tags text[])
    on conflict do nothing;
  get diagnostics written = row_count;
  return written;
end;
$$;

revoke all on function public.commercial_members(uuid),public.create_commercial_contact(uuid,text,text,text,text,boolean),public.import_commercial_leads(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.commercial_members(uuid),public.create_commercial_contact(uuid,text,text,text,text,boolean),public.import_commercial_leads(uuid,jsonb) to authenticated;

create function public.bulk_commercial_deals(org uuid, records jsonb, target_stage text, archived boolean) returns integer
language plpgsql security invoker set search_path = '' as $$
declare changed integer;
begin
  if records is null or jsonb_typeof(records)<>'array' or jsonb_array_length(records) not between 1 and 50
    or octet_length(records::text)>5000 or ((target_stage is null) = (archived is null)) then
    raise exception 'Invalid batch' using errcode='23514';
  end if;
  perform d.id from public.crm_opportunities d where d.organization_id=org and d.id in (select id from jsonb_to_recordset(records) as r(id uuid)) order by d.id for update;
  if target_stage is not null then
    update public.crm_opportunities d set stage=target_stage from jsonb_to_recordset(records) as r(id uuid,revision integer)
      where d.organization_id=org and d.id=r.id and d.revision=r.revision;
  else
    update public.crm_opportunities d set archived_at=case when archived then now() else null end from jsonb_to_recordset(records) as r(id uuid,revision integer)
      where d.organization_id=org and d.id=r.id and d.revision=r.revision;
  end if;
  get diagnostics changed=row_count;
  if changed<>jsonb_array_length(records) then raise exception 'Batch changed' using errcode='40001'; end if;
  return changed;
end;
$$;
revoke all on function public.bulk_commercial_deals(uuid,jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.bulk_commercial_deals(uuid,jsonb,text,boolean) to authenticated;

create function public.follow_commercial_deal(org uuid, model uuid, opportunity uuid, request_id uuid, expected_revision integer, event_kind text, next_date date, event_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform saints_private.commercial_writer(org);
  perform from public.crm_opportunities where organization_id=org and crm_id=model and id=opportunity and archived_at is null for update;
  if not found then raise exception 'Deal unavailable' using errcode='P0002'; end if;
  if event_kind='lost' and coalesce(length(btrim(event_note)),0) not between 1 and 240 then
    raise exception 'Loss reason required' using errcode='23514';
  end if;
  perform public.record_crm_follow_up(org,model,opportunity,request_id,expected_revision,event_kind,next_date,event_note);
  if event_kind='lost' then
    update public.crm_opportunities set loss_reason=btrim(event_note)
      where organization_id=org and crm_id=model and id=opportunity and revision=expected_revision+1 and loss_reason is distinct from btrim(event_note);
  end if;
end;
$$;
revoke all on function public.follow_commercial_deal(uuid,uuid,uuid,uuid,integer,text,date,text) from public,anon,authenticated;
grant execute on function public.follow_commercial_deal(uuid,uuid,uuid,uuid,integer,text,date,text) to authenticated;

create or replace function public.workspace_search(org uuid, term text, search_kind text, page_offset integer)
returns table (kind text, resource_id uuid, model_id uuid, title text)
language sql stable security invoker set search_path = '' as $$
  with needle as (
    select translate(lower(trim(term)), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') as text
    where char_length(trim(term)) between 2 and 80 and page_offset between 0 and 500
      and search_kind in ('all','budget','contact','model','offer','lead','customer','document')
  ), records as (
    select 'budget'::text as kind, o.id as resource_id, o.crm_id as model_id, o.title
    from public.crm_opportunities o where o.organization_id=org and o.archived_at is null and search_kind in ('all','budget')
    union all select 'contact',o.id,o.crm_id,o.contact from public.crm_opportunities o
      where o.organization_id=org and o.archived_at is null and o.contact_id is null and search_kind in ('all','contact')
    union all select 'model',m.id,m.id,m.name from public.crm_configurations m where m.organization_id=org and search_kind in ('all','model')
    union all select 'offer',f.opportunity_id,f.crm_id,f.title from public.crm_offers f where f.organization_id=org and search_kind in ('all','offer')
    union all select 'lead',l.id,null,l.name from public.commercial_leads l where l.organization_id=org and l.archived_at is null and search_kind in ('all','lead')
    union all select 'customer',c.id,null,c.name from public.commercial_contacts c where c.organization_id=org and c.archived_at is null and search_kind in ('all','customer','contact')
    union all select 'document',d.id,null,d.title from public.commercial_documents d where d.organization_id=org and search_kind in ('all','document')
  ), normalized as (
    select r.*, translate(lower(r.title), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') as lookup from records r
  )
  select r.kind,r.resource_id,r.model_id,r.title from normalized r cross join needle n where strpos(r.lookup,n.text)>0
  order by (r.lookup = n.text) desc,(strpos(r.lookup,n.text) = 1) desc,r.lookup,r.kind,r.resource_id
  limit 13 offset greatest(0,least(page_offset,500));
$$;
