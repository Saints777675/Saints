create function saints_private.commercial_proposal_complete(snapshot jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(snapshot->>'scope','') ~ '[^[:space:]]'
     and coalesce(snapshot->>'items','') ~ '[^[:space:]]'
     and coalesce(snapshot->>'terms','') ~ '[^[:space:]]'
     and coalesce(snapshot->>'expires_on','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';
$$;
revoke all on function saints_private.commercial_proposal_complete(jsonb) from public,anon,authenticated;

create function saints_private.validate_commercial_document_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select from public.commercial_documents d
    where d.organization_id=new.organization_id and d.id=new.document_id and d.kind in ('proposal','quote')
  ) and not saints_private.commercial_proposal_complete(new.snapshot) then
    raise exception 'Complete the proposal before saving' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function saints_private.validate_commercial_document_version() from public,anon,authenticated;
create trigger validate_commercial_document_version
before insert on public.commercial_document_versions
for each row execute function saints_private.validate_commercial_document_version();

create function saints_private.validate_commercial_document_approval() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.approved_version is null then return new; end if;
  if not exists (
    select from public.commercial_document_versions v
    where v.organization_id=new.organization_id and v.document_id=new.id and v.version=new.approved_version
      and saints_private.commercial_proposal_complete(v.snapshot)
  ) then raise exception 'Complete the proposal before approval' using errcode='23514'; end if;
  -- Keep approval and contact archiving ordered within a single transaction.
  perform from public.commercial_contacts c
  where c.organization_id=new.organization_id and c.id=new.contact_id and c.archived_at is null for update;
  if not found then raise exception 'Restore the contact before approval' using errcode='23514'; end if;
  return new;
end;
$$;
revoke all on function saints_private.validate_commercial_document_approval() from public,anon,authenticated;
create trigger validate_commercial_document_approval
before update of approved_version on public.commercial_documents
for each row when (old.approved_version is distinct from new.approved_version)
execute function saints_private.validate_commercial_document_approval();
