-- Staging only. Apply after push_delivery.sql. Keep APNs sandbox and production in separate databases.
begin;
create function public.claim_ios_push(p_limit integer default 10)
returns table(delivery_id uuid, claim_id uuid, attempt integer)
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.push_deliveries(event_id, device_id)
  select e.id, r.device_id from public.push_outbox e
  cross join lateral public.push_recipients(e.id) r
  where e.created_at > now() - interval '1 hour' and r.platform = 'ios'
  on conflict (event_id, device_id) do nothing;
  update public.push_deliveries d set state = 'failed', lease_id = null, lease_until = null
  where d.state = 'leased' and d.lease_until <= now() and d.attempts >= 5;
  return query
    with candidates as (
      select d.id from public.push_deliveries d
      join public.push_outbox e on e.id = d.event_id
      join public.push_devices p on p.id = d.device_id
      where p.platform = 'ios' and e.created_at > now() - interval '1 hour'
        and d.attempts < 5
        and ((d.state = 'pending' and d.next_attempt_at <= now())
          or (d.state = 'leased' and d.lease_until <= now()))
      order by d.next_attempt_at, d.id
      limit least(10, greatest(1, coalesce(p_limit,10)))
      for update of d skip locked
    )
    update public.push_deliveries d set state = 'leased', attempts = d.attempts + 1,
      lease_id = gen_random_uuid(), lease_until = now() + interval '5 minutes'
    from candidates c where d.id = c.id
    returning d.id, d.lease_id, d.attempts;
end;
$$;

-- Recheck membership, consent, expiry and token immediately before each send.
create function public.current_ios_push(p_delivery uuid, p_claim uuid)
returns table(event_id uuid, category text, token text, expires_at timestamptz)
language sql security invoker set search_path = '' stable as $$
  select e.id, e.category, r.token, e.created_at + interval '1 hour'
  from public.push_deliveries d
  join public.push_outbox e on e.id = d.event_id
  cross join lateral public.push_recipients(e.id) r
  where d.id = p_delivery and d.lease_id = p_claim and d.state = 'leased'
    and d.lease_until > now() and r.device_id = d.device_id and r.platform = 'ios';
$$;

-- Do not remove a refreshed token in response to an old send failure.
create function public.finish_ios_push(
  p_delivery uuid, p_claim uuid, p_result text, p_retry_seconds integer default 60,
  p_sent_token text default null, p_invalidated_at timestamptz default null
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  target public.push_deliveries%rowtype;
begin
  if p_result is null or p_result not in ('sent','retry','failed','cancelled','unregistered') then
    raise exception 'invalid delivery result' using errcode = '22023';
  end if;
  select * into target from public.push_deliveries
  where id = p_delivery and state = 'leased' and lease_id = p_claim and lease_until > now()
  for update;
  if not found then return; end if;
  if p_result = 'unregistered' and p_sent_token is not null and p_invalidated_at is not null then
    delete from public.push_devices
    where id = target.device_id and token = p_sent_token and platform = 'ios' and updated_at <= p_invalidated_at;
    if found then return; end if; -- cascade removed the delivery
  end if;
  update public.push_deliveries set
    state = case
      when p_result = 'sent' then 'sent'
      when p_result = 'retry' and target.attempts < 5 then 'pending'
      when p_result in ('cancelled','unregistered') then 'cancelled'
      else 'failed' end,
    next_attempt_at = now() + make_interval(secs => greatest(60, least(86400, coalesce(p_retry_seconds,60)))),
    lease_id = null, lease_until = null
  where id = target.id;
end;
$$;

revoke all on function public.claim_ios_push(integer) from public, anon, authenticated;
revoke all on function public.current_ios_push(uuid,uuid) from public, anon, authenticated;
revoke all on function public.finish_ios_push(uuid,uuid,text,integer,text,timestamptz) from public, anon, authenticated;
grant execute on function public.claim_ios_push(integer) to service_role;
grant execute on function public.current_ios_push(uuid,uuid) to service_role;
grant execute on function public.finish_ios_push(uuid,uuid,text,integer,text,timestamptz) to service_role;


commit;
