-- Earlier personal workspaces were created before automotive became the only offered segment.
-- The owner and membership already exist through workspace_organization_sync.
update public.organizations o
set segment = 'estetica_automotiva'
where o.segment is null
  and exists (
    select 1 from public.organization_members m
    where m.organization_id = o.id and m.user_id = o.workspace_owner_id and m.role = 'owner'
  );
