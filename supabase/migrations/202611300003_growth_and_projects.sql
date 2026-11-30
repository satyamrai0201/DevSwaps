alter table public.profiles add column if not exists timezone text not null default 'UTC';

create table if not exists public.daily_learning_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_date date not null,
  activity_type text not null default 'check_in' check (activity_type in ('check_in','session','project')),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique(user_id, activity_date)
);
create index if not exists daily_learning_logs_user_date_idx on public.daily_learning_logs(user_id, activity_date desc);

create table if not exists public.student_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  summary text not null default '',
  description text not null default '',
  skills text[] not null default '{}',
  role text not null default '',
  repo_url text not null default '',
  live_url text not null default '',
  cover_url text not null default '',
  visibility text not null default 'public' check (visibility in ('public','private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists student_projects_user_updated_idx on public.student_projects(user_id, updated_at desc);

create table if not exists public.recruiter_projects (
  id uuid primary key default gen_random_uuid(),
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  summary text not null default '',
  description text not null default '',
  skills text[] not null default '{}',
  budget_min numeric(12,2),
  budget_max numeric(12,2),
  currency text not null default 'INR',
  duration_weeks integer,
  status text not null default 'open' check (status in ('open','paused','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists recruiter_projects_owner_updated_idx on public.recruiter_projects(recruiter_id, updated_at desc);

create table if not exists public.project_invites (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.recruiter_projects(id) on delete cascade,
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  message text not null default '',
  status text not null default 'pending' check (status in ('pending','interested','declined','withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(project_id, student_id)
);
create index if not exists project_invites_student_created_idx on public.project_invites(student_id, created_at desc);

alter table public.daily_learning_logs enable row level security;
alter table public.student_projects enable row level security;
alter table public.recruiter_projects enable row level security;
alter table public.project_invites enable row level security;

grant select on public.daily_learning_logs, public.student_projects, public.recruiter_projects, public.project_invites to authenticated;
grant select, insert, update, delete on public.daily_learning_logs, public.student_projects, public.recruiter_projects, public.project_invites to service_role;
create policy "daily activity private" on public.daily_learning_logs for select to authenticated using (auth.uid() = user_id);
create policy "student projects public read" on public.student_projects for select to authenticated using (visibility = 'public' or auth.uid() = user_id);
create policy "recruiter projects public read" on public.recruiter_projects for select to authenticated using (status = 'open');
create policy "project invite participants read" on public.project_invites for select to authenticated using (auth.uid() = recruiter_id or auth.uid() = student_id);
