alter table public.session_requests
  add column if not exists meet_url text not null default '',
  add column if not exists calendar_event_id text not null default '';

create table if not exists public.recruiter_interviews (
  id uuid primary key default gen_random_uuid(),
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.recruiter_projects(id) on delete set null,
  proposed_time jsonb not null default '{}'::jsonb,
  message text not null default '',
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  meet_url text not null default '',
  calendar_event_id text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  responded_at timestamptz
);
create index if not exists recruiter_interviews_recruiter_idx
  on public.recruiter_interviews(recruiter_id, created_at desc);
create index if not exists recruiter_interviews_student_idx
  on public.recruiter_interviews(student_id, created_at desc);

alter table public.recruiter_interviews enable row level security;
grant select on public.recruiter_interviews to authenticated;
grant select, insert, update, delete on public.recruiter_interviews to service_role;
drop policy if exists "interview participants read" on public.recruiter_interviews;
create policy "interview participants read" on public.recruiter_interviews
  for select to authenticated using (auth.uid() = recruiter_id or auth.uid() = student_id);
