-- DevSwap production schema. Application data is accessed only through the
-- backend API; its service key must never be shipped to a browser.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'STUDENT' check (role in ('STUDENT', 'RECRUITER')),
  email text not null unique,
  name text not null,
  college text not null default '',
  grad_year integer,
  company text not null default '',
  avatar text not null default '',
  bio text not null default '',
  handles jsonb not null default '{"github":"","leetcode":"","codeforces":""}'::jsonb,
  availability jsonb not null default '[]'::jsonb,
  target_roles text[] not null default '{}',
  badges jsonb not null default '[]'::jsonb,
  reputation jsonb not null default '{"score":0,"sessionCount":0,"confidenceFactor":0}'::jsonb,
  is_onboarded boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.passports (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  score integer not null default 0 check (score between 0 and 100),
  sub_scores jsonb not null default '{}'::jsonb,
  platform_stats jsonb not null default '{}'::jsonb,
  strong_topics text[] not null default '{}',
  weak_topics text[] not null default '{}',
  topic_counts jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz not null default now()
);

create table if not exists public.snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  score integer not null default 0 check (score between 0 and 100),
  topic_counts jsonb not null default '{}'::jsonb,
  unique (user_id, date)
);
create index if not exists snapshots_user_date_idx on public.snapshots(user_id, date desc);

create table if not exists public.session_requests (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles(id),
  to_user uuid not null references public.profiles(id),
  topics_offered text[] not null default '{}',
  topics_requested text[] not null default '{}',
  proposed_time jsonb not null default '{}'::jsonb,
  message text not null default '',
  status text not null default 'pending' check (status in ('pending','accepted','declined','completed','cancelled')),
  room_id text not null unique,
  checklist jsonb not null default '[]'::jsonb,
  shared_notes text not null default '',
  code_snippet jsonb not null default '{"language":"javascript","code":""}'::jsonb,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists session_requests_participants_idx on public.session_requests(from_user, to_user, status);

create table if not exists public.ratings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.session_requests(id) on delete cascade,
  rater uuid not null references public.profiles(id),
  ratee uuid not null references public.profiles(id),
  clarity integer not null check (clarity between 1 and 5),
  helpfulness integer not null check (helpfulness between 1 and 5),
  punctuality integer not null check (punctuality between 1 and 5),
  overall numeric(2,1) not null check (overall between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now(),
  unique(session_id, rater)
);
create index if not exists ratings_ratee_created_idx on public.ratings(ratee, created_at desc);

create table if not exists public.shortlists (
  id uuid primary key default gen_random_uuid(),
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  notes text not null default '',
  student_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists shortlists_recruiter_updated_idx on public.shortlists(recruiter_id, updated_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  data jsonb not null default '{}'::jsonb,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications(user_id, created_at desc);

-- Keep student identity private to the backend. Recruiter results are built by
-- the server from explicit public fields, never from this full profile table.
alter table public.profiles enable row level security;
alter table public.passports enable row level security;
alter table public.snapshots enable row level security;
alter table public.session_requests enable row level security;
alter table public.ratings enable row level security;
alter table public.shortlists enable row level security;
alter table public.notifications enable row level security;

grant usage on schema public to authenticated, service_role;
grant select on public.profiles, public.passports, public.snapshots, public.session_requests,
  public.ratings, public.shortlists, public.notifications to authenticated;
grant select, insert, update, delete on public.profiles, public.passports, public.snapshots,
  public.session_requests, public.ratings, public.shortlists, public.notifications to service_role;

create policy "profiles read own" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "passport read own" on public.passports for select to authenticated using (auth.uid() = user_id);
create policy "snapshot read own" on public.snapshots for select to authenticated using (auth.uid() = user_id);
create policy "session participants read" on public.session_requests for select to authenticated using (auth.uid() = from_user or auth.uid() = to_user);
create policy "ratings public read" on public.ratings for select to authenticated using (true);
create policy "shortlists recruiter read" on public.shortlists for select to authenticated using (auth.uid() = recruiter_id);
create policy "notifications owner read" on public.notifications for select to authenticated using (auth.uid() = user_id);

-- Supabase Auth creates an app profile automatically. App-side provisioning
-- fills in optional student/recruiter fields on the first authenticated API call.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name, role, college, company, grad_year, handles, avatar)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case when new.raw_user_meta_data ->> 'role' = 'RECRUITER' then 'RECRUITER' else 'STUDENT' end,
    coalesce(new.raw_user_meta_data ->> 'college', ''),
    coalesce(new.raw_user_meta_data ->> 'company', ''),
    case
      when new.raw_user_meta_data ->> 'gradYear' ~ '^[0-9]{4}$' then (new.raw_user_meta_data ->> 'gradYear')::integer
      else null
    end,
    coalesce(new.raw_user_meta_data -> 'handles', '{"github":"","leetcode":"","codeforces":""}'::jsonb),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', '')
  ) on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_auth_user();
