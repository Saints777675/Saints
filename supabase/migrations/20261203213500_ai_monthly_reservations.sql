-- Keep the established RPC and lock. This adds a shared per-account ceiling to the process limits.
create or replace function saints_private.reserve_ai_request(request_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  moment timestamptz;
  minute_requests integer;
  day_requests integer;
  month_requests integer;
begin
  if actor is null then raise insufficient_privilege; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('saints.ai:' || actor::text, 0));
  moment := clock_timestamp();
  delete from saints_private.ai_rate_limits limits
    where limits.user_id = actor and limits.created_at <= moment - interval '720 hours';
  if exists (select 1 from saints_private.ai_rate_limits limits
    where limits.user_id = actor and limits.request_id = reserve_ai_request.request_id) then
    return 'duplicate';
  end if;
  select count(*) filter (where limits.created_at > moment - interval '1 minute'),
    count(*) filter (where limits.created_at > moment - interval '24 hours'), count(*)
    into minute_requests, day_requests, month_requests
    from saints_private.ai_rate_limits limits where limits.user_id = actor;
  if minute_requests >= 5 or day_requests >= 30 or month_requests >= 300 then return 'limited'; end if;
  insert into saints_private.ai_rate_limits (user_id, request_id, created_at) values (actor, request_id, moment);
  return 'accepted';
end;
$$;
