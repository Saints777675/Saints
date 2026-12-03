create index crm_follow_up_events_actor_idx
  on public.crm_follow_up_events (actor_id);

create index crm_follow_up_events_opportunity_idx
  on public.crm_follow_up_events (organization_id, crm_id, opportunity_id, occurred_at desc, id);
