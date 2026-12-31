grant update (identifier, brand, model, color, year, notes)
  on public.customer_assets to authenticated;

create policy update_customer_asset on public.customer_assets for update to authenticated
  using (exists (
    select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = customer_assets.organization_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'member')
      and o.segment = 'estetica_automotiva'
  ))
  with check (exists (
    select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = customer_assets.organization_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'member')
      and o.segment = 'estetica_automotiva'
  ));
