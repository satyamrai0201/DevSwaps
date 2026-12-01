-- DevSwap's private, in-app meeting records. Provider credentials stay server-side.
alter table public.session_requests
  drop column if exists checklist,
  drop column if exists meet_url,
  drop column if exists calendar_event_id,
  add column if not exists daily_room_name text,
  add column if not exists daily_room_url text,
  add column if not exists meeting_expires_at timestamptz,
  add column if not exists interview_prompt text not null default '',
  add column if not exists meeting_code jsonb not null default '{"language":"javascript","code":""}'::jsonb;

alter table public.recruiter_interviews
  drop column if exists meet_url,
  drop column if exists calendar_event_id,
  add column if not exists daily_room_name text,
  add column if not exists daily_room_url text,
  add column if not exists meeting_expires_at timestamptz,
  add column if not exists interview_prompt text not null default '',
  add column if not exists meeting_code jsonb not null default '{"language":"javascript","code":""}'::jsonb,
  add column if not exists shared_notes text not null default '';

alter table public.recruiter_interviews drop constraint if exists recruiter_interviews_status_check;
alter table public.recruiter_interviews add constraint recruiter_interviews_status_check
  check (status in ('pending','accepted','declined','cancelled','completed'));

create table if not exists public.meeting_notes (
  id uuid primary key default gen_random_uuid(),
  meeting_type text not null check (meeting_type in ('session','interview')),
  meeting_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '',
  updated_at timestamptz not null default now(),
  unique (meeting_type, meeting_id, user_id)
);

create table if not exists public.meeting_messages (
  id uuid primary key default gen_random_uuid(),
  meeting_type text not null check (meeting_type in ('session','interview')),
  meeting_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  user_name text not null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists meeting_messages_lookup_idx
  on public.meeting_messages(meeting_type, meeting_id, created_at desc);

alter table public.meeting_notes enable row level security;
alter table public.meeting_messages enable row level security;
grant select on public.meeting_notes, public.meeting_messages to authenticated;
grant all on public.meeting_notes, public.meeting_messages to service_role;
grant select, insert, update, delete on public.meeting_notes, public.meeting_messages to service_role;
