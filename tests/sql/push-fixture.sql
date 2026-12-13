-- Ephemeral PostgreSQL fixture, NOT a Supabase migration.
-- Minimal table shapes taken from the application's migrations.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
grant usage on schema auth to authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create table public.profiles (id uuid primary key, is_active boolean not null default true);
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id),
  message text not null, created_at timestamptz not null default now()
);
create table public.meeting_ideas (
  id uuid primary key default gen_random_uuid(), author_id uuid not null references public.profiles(id),
  day date not null, title text not null, created_at timestamptz not null default now()
);
create table public.meeting_events (
  id uuid primary key default gen_random_uuid(), event_type text not null check(event_type = 'jackpot'),
  day date not null, created_at timestamptz not null default now()
);
grant select on public.profiles to service_role;
insert into public.profiles(id,is_active) values
 ('00000000-0000-4000-8000-000000000001',true),
 ('00000000-0000-4000-8000-000000000002',true),
 ('00000000-0000-4000-8000-000000000003',false);
