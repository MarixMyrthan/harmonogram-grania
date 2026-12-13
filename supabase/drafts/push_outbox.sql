-- Staging only; apply after push_devices.sql, before enabling any sender.
-- Only event identifiers and category; no message, name, PIN, or private note.
begin;
create table public.push_outbox (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('chat','jackpot','ideas')),
  source_id uuid not null,
  actor_id uuid,
  created_at timestamptz not null default now(),
  unique(category, source_id)
);
alter table public.push_outbox enable row level security;
revoke all on public.push_outbox from public, anon, authenticated;
grant select, insert, delete on public.push_outbox to service_role;

create function public.enqueue_push_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'chat_messages' then
    insert into public.push_outbox(category, source_id, actor_id)
    values ('chat', new.id, new.user_id) on conflict do nothing;
  elsif tg_table_name = 'meeting_ideas' then
    insert into public.push_outbox(category, source_id, actor_id)
    values ('ideas', new.id, new.author_id) on conflict do nothing;
  elsif tg_table_name = 'meeting_events' then
    if new.event_type = 'jackpot' then
      insert into public.push_outbox(category, source_id)
      values ('jackpot', new.id) on conflict do nothing;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.enqueue_push_event() from public, anon, authenticated;

-- Deliberately no trigger installation yet. These three triggers are enabled
-- only when a delivery worker and retention job are ready in staging.
-- create trigger push_chat after insert on public.chat_messages for each row execute function public.enqueue_push_event();
-- create trigger push_ideas after insert on public.meeting_ideas for each row execute function public.enqueue_push_event();
-- create trigger push_jackpot after insert on public.meeting_events for each row execute function public.enqueue_push_event();

-- Service-only recipient selection: recheck active membership and preferences
-- at delivery, exclude the author, ignore expired registrations and old events.
create function public.push_recipients(p_event_id uuid)
returns table(device_id uuid, platform text, token text)
language sql security invoker set search_path = '' stable as $$
  select d.id, d.platform, d.token
  from public.push_outbox e
  join public.push_devices d on d.user_id is distinct from e.actor_id
  join public.profiles p on p.id = d.user_id and p.is_active
  where e.id = p_event_id
    and e.created_at > now() - interval '1 hour'
    and d.updated_at > now() - interval '30 days'
    and case e.category when 'chat' then d.chat_enabled
      when 'ideas' then d.ideas_enabled when 'jackpot' then d.jackpot_enabled else false end;
$$;
revoke all on function public.push_recipients(uuid) from public, anon, authenticated;
grant execute on function public.push_recipients(uuid) to service_role;
commit;
