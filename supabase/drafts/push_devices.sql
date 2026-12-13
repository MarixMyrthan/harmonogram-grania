-- Staging only. Do not copy to migrations before reviewing and testing.
begin;
create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  installation_id uuid not null,
  platform text not null check (platform in ('android','ios')),
  token text not null check (length(token) between 1 and 4096),
  chat_enabled boolean not null default false,
  jackpot_enabled boolean not null default false,
  ideas_enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (platform, token),
  unique (user_id, installation_id)
);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from public, anon, authenticated;
grant select, insert, update, delete on public.push_devices to service_role;

-- Callable only by a signed-in user; identity is never supplied by the client.
-- Never return tokens. Cross-account token conflicts fail instead of transferring ownership.
create function public.register_push_device(
  p_installation_id uuid, p_platform text, p_token text,
  p_chat boolean, p_jackpot boolean, p_ideas boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  -- Lock the active profile against concurrent blocking until registration commits.
  if owner_id is null then raise exception 'inactive account' using errcode = '42501'; end if;
  perform 1 from public.profiles where id = owner_id and is_active for share;
  if not found then raise exception 'inactive account' using errcode = '42501'; end if;
  if p_installation_id is null or p_platform is null or p_platform not in ('android','ios')
    or p_token is null or length(p_token) not between 1 and 4096
    or p_token ~ '[[:space:][:cntrl:]]'
    or p_chat is null or p_jackpot is null or p_ideas is null
    or not (p_chat or p_jackpot or p_ideas) then
    raise exception 'invalid registration' using errcode = '22023';
  end if;
  -- Serialize registrations for this account and limit active installations.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text, 9217));
  delete from public.push_devices where user_id = owner_id and updated_at < now() - interval '30 days';
  if not exists (select 1 from public.push_devices where user_id = owner_id and installation_id = p_installation_id)
    and (select count(*) from public.push_devices where user_id = owner_id) >= 10 then
    raise exception 'installation limit reached' using errcode = '54000';
  end if;
  insert into public.push_devices(user_id, installation_id, platform, token, chat_enabled, jackpot_enabled, ideas_enabled)
  values(owner_id, p_installation_id, p_platform, p_token, p_chat, p_jackpot, p_ideas)
  on conflict (user_id, installation_id) do update set
    platform = excluded.platform, token = excluded.token, chat_enabled = excluded.chat_enabled,
    jackpot_enabled = excluded.jackpot_enabled, ideas_enabled = excluded.ideas_enabled, updated_at = now();
exception when unique_violation then
  raise exception 'registration conflict' using errcode = '23505';
end;
$$;
revoke all on function public.register_push_device(uuid,text,text,boolean,boolean,boolean) from public, anon, authenticated;
grant execute on function public.register_push_device(uuid,text,text,boolean,boolean,boolean) to authenticated;

create function public.unregister_push_device(p_installation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null then raise exception 'authentication required' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text, 9217));
  delete from public.push_devices where user_id = owner_id and installation_id = p_installation_id;
end;
$$;
revoke all on function public.unregister_push_device(uuid) from public, anon, authenticated;
grant execute on function public.unregister_push_device(uuid) to authenticated;

-- Blocking a member permanently removes registrations, even after reactivation.
create function public.revoke_inactive_push_devices()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_active is false then
    delete from public.push_devices where user_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.revoke_inactive_push_devices() from public, anon, authenticated;
create trigger revoke_inactive_push_devices after update of is_active on public.profiles
for each row when (old.is_active is distinct from new.is_active)
execute function public.revoke_inactive_push_devices();
commit;
