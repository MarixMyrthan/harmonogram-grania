-- Proposed schema only; not deployed. Service role exclusively.
create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  installation_id uuid not null,
  platform text not null check (platform in ('android','ios')),
  token text not null check (length(token) between 1 and 4096),
  enabled boolean not null default false,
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
-- Do not create client-facing policies. A verified Edge Function must enforce
-- identity, active membership, rate limits, opt-in and token rotation.
