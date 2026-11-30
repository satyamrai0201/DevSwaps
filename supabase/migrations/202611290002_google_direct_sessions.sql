-- Direct Google sign-in uses verified Google identities plus opaque app sessions.
-- Remove the Supabase Auth user foreign key so profiles can be provisioned from
-- verified Google accounts while preserving existing profile IDs and related data.
alter table public.profiles alter column id set default gen_random_uuid();
alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles add column if not exists google_sub text;
create unique index if not exists profiles_google_sub_idx on public.profiles(google_sub) where google_sub is not null;

create table if not exists public.app_sessions (
  token_hash text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists app_sessions_user_idx on public.app_sessions(user_id);
create index if not exists app_sessions_expiry_idx on public.app_sessions(expires_at);
alter table public.app_sessions enable row level security;
grant all on public.app_sessions to service_role;

-- The application now verifies Google credentials directly; Supabase Auth is
-- no longer used to provision profile rows.
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_auth_user();
