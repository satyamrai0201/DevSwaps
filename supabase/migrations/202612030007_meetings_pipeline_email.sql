-- Meeting lifecycle, Google Calendar integration, recruiter pipeline, and email outbox.
alter table public.session_requests drop constraint if exists session_requests_status_check;
update public.session_requests set status = case status when 'pending' then 'requested' when 'accepted' then 'scheduled' else status end;
alter table public.session_requests add constraint session_requests_status_check
  check (status in ('requested','scheduled','in_progress','completed','cancelled','rescheduled','no_show','declined'));
alter table public.session_requests
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists meet_url text not null default '',
  add column if not exists calendar_event_id text not null default '',
  add column if not exists organizer_id uuid references public.profiles(id) on delete set null,
  add column if not exists pending_time jsonb,
  add column if not exists rescheduled_by uuid references public.profiles(id) on delete set null,
  add column if not exists reminder_24_sent_at timestamptz,
  add column if not exists reminder_1_sent_at timestamptz;

alter table public.recruiter_interviews drop constraint if exists recruiter_interviews_status_check;
update public.recruiter_interviews set status = case status when 'pending' then 'requested' when 'accepted' then 'scheduled' else status end;
alter table public.recruiter_interviews add constraint recruiter_interviews_status_check
  check (status in ('requested','scheduled','in_progress','completed','cancelled','rescheduled','no_show','declined'));
alter table public.recruiter_interviews
  add column if not exists meet_url text not null default '',
  add column if not exists calendar_event_id text not null default '',
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists organizer_id uuid references public.profiles(id) on delete set null,
  add column if not exists pending_time jsonb,
  add column if not exists rescheduled_by uuid references public.profiles(id) on delete set null,
  add column if not exists reminder_24_sent_at timestamptz,
  add column if not exists reminder_1_sent_at timestamptz;

create table if not exists public.google_calendar_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  refresh_token_ciphertext text not null,
  google_email text not null default '',
  scopes text[] not null default '{}',
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.google_calendar_accounts enable row level security;
grant select, insert, update, delete on public.google_calendar_accounts to service_role;

create table if not exists public.google_oauth_states (
  nonce text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null
);
alter table public.google_oauth_states enable row level security;
grant select, insert, update, delete on public.google_oauth_states to service_role;

create table if not exists public.meeting_activity (
  id uuid primary key default gen_random_uuid(),
  meeting_type text not null check (meeting_type in ('session','interview')),
  meeting_id uuid not null,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists meeting_activity_lookup_idx on public.meeting_activity(meeting_type, meeting_id, created_at desc);
alter table public.meeting_activity enable row level security;
grant select, insert, update, delete on public.meeting_activity to service_role;

create table if not exists public.recruiter_roles (
  id uuid primary key default gen_random_uuid(),
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null default '',
  required_skills text[] not null default '{}',
  role_type text not null default 'Full-time',
  location text not null default 'Remote',
  grad_year_min integer,
  grad_year_max integer,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists recruiter_roles_open_idx on public.recruiter_roles(status, created_at desc);
alter table public.recruiter_roles enable row level security;
grant select, insert, update, delete on public.recruiter_roles to service_role;

create table if not exists public.role_applications (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.recruiter_roles(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'applied' check (status in ('applied','reviewing','interview','rejected','offer','hired','withdrawn')),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(role_id, student_id)
);
create index if not exists role_applications_student_idx on public.role_applications(student_id, created_at desc);
create index if not exists role_applications_role_idx on public.role_applications(role_id, created_at desc);
alter table public.role_applications enable row level security;
grant select, insert, update, delete on public.role_applications to service_role;

create table if not exists public.hiring_candidates (
  id uuid primary key default gen_random_uuid(),
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid references public.recruiter_roles(id) on delete set null,
  stage text not null default 'sourced' check (stage in ('sourced','shortlisted','contacted','interview_scheduled','interviewed','offer','hired','rejected')),
  notes text not null default '',
  scorecard jsonb not null default '{}'::jsonb,
  next_action text not null default '',
  next_action_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(recruiter_id, student_id, role_id)
);
create index if not exists hiring_candidates_recruiter_stage_idx on public.hiring_candidates(recruiter_id, stage, updated_at desc);
alter table public.hiring_candidates enable row level security;
grant select, insert, update, delete on public.hiring_candidates to service_role;
insert into public.hiring_candidates (recruiter_id, student_id, stage, notes)
select distinct s.recruiter_id, candidate_id, 'sourced', s.notes
from public.shortlists s cross join lateral unnest(s.student_ids) as candidate_id
join public.profiles p on p.id = candidate_id and p.role = 'STUDENT'
where not exists (
  select 1 from public.hiring_candidates h
  where h.recruiter_id = s.recruiter_id and h.student_id = candidate_id and h.role_id is null
);

create table if not exists public.hiring_activity (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.hiring_candidates(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists hiring_activity_candidate_idx on public.hiring_activity(candidate_id, created_at desc);
alter table public.hiring_activity enable row level security;
grant select, insert, update, delete on public.hiring_activity to service_role;

create table if not exists public.email_templates (
  id uuid primary key default gen_random_uuid(),
  recruiter_id uuid references public.profiles(id) on delete cascade,
  template_key text not null,
  subject text not null,
  body text not null,
  updated_at timestamptz not null default now(),
  unique(recruiter_id, template_key)
);
create table if not exists public.email_automations (
  id uuid primary key default gen_random_uuid(),
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  stage text not null,
  template_key text not null,
  enabled boolean not null default false,
  unique(recruiter_id, stage)
);
create table if not exists public.email_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  unsubscribed_at timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  recruiter_id uuid references public.profiles(id) on delete set null,
  recipient_email text not null,
  related_type text not null default 'system',
  related_id uuid,
  template_key text not null,
  subject text not null,
  body text not null,
  variables jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued','sending','sent','failed','cancelled')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text not null default '',
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists email_outbox_queue_idx on public.email_outbox(status, next_attempt_at, created_at);
create index if not exists email_outbox_related_idx on public.email_outbox(related_type, related_id, created_at desc);
alter table public.email_templates enable row level security;
alter table public.email_automations enable row level security;
alter table public.email_preferences enable row level security;
alter table public.email_outbox enable row level security;
grant select, insert, update, delete on public.email_templates, public.email_automations, public.email_preferences, public.email_outbox to service_role;

create or replace function public.claim_email_outbox(batch_size integer default 25)
returns setof public.email_outbox language sql security definer set search_path = public as $$
  with picked as (
    select id from public.email_outbox
    where status = 'queued' and next_attempt_at <= now()
    order by next_attempt_at, created_at
    for update skip locked limit greatest(1, least(batch_size, 100))
  )
  update public.email_outbox e set status = 'sending', attempts = attempts + 1, updated_at = now()
  from picked where e.id = picked.id returning e.*;
$$;
grant execute on function public.claim_email_outbox(integer) to service_role;

insert into public.email_templates (recruiter_id,template_key,subject,body)
select null, defaults.template_key, defaults.subject, replace(defaults.body, E'\\n', chr(10)) from (values
  ('outreach','A role that may fit you at {company}','Hi {candidate_name},\n\nI came across your Skill Passport and thought your experience could fit {role} at {company}.\n\nWould you be open to a brief conversation?\n\n{unsubscribe_link}'),
  ('interview_invite','Interview invitation: {role} at {company}','Hi {candidate_name},\n\nWe would like to invite you to interview for {role} at {company}.\n\nTime: {time}\nJoin: {meet_link}\n\n{unsubscribe_link}'),
  ('reminder','Reminder: {role} meeting','Hi {candidate_name},\n\nYour meeting for {role} is coming up at {time}.\nJoin: {meet_link}\n\n{unsubscribe_link}'),
  ('reschedule','Updated meeting time for {role}','Hi {candidate_name},\n\nThe meeting for {role} has been updated.\nNew time: {time}\nJoin: {meet_link}\n\n{unsubscribe_link}'),
  ('cancellation','Update about {role}','Hi {candidate_name},\n\nThe meeting or application update for {role} is: {status}.\n\n{unsubscribe_link}'),
  ('rejection','Thank you for your interest in {role}','Hi {candidate_name},\n\nThank you for applying for {role} at {company}. We will not be moving forward at this time.\n\n{unsubscribe_link}'),
  ('offer','An offer from {company}','Hi {candidate_name},\n\nWe are pleased to share an offer for {role} at {company}.\n\n{unsubscribe_link}'),
  ('thank_you','Thank you for meeting with {company}','Hi {candidate_name},\n\nThank you for speaking with us about {role}. We appreciate your time.\n\n{unsubscribe_link}'),
  ('session_booked','Your DevSwap peer session is scheduled','Hi {candidate_name},\n\nYour peer session is set for {time}.\nJoin: {meet_link}\n\n{unsubscribe_link}'),
  ('feedback_request','Share feedback on your DevSwap session','Hi {candidate_name},\n\nYour session has ended. Please sign in to DevSwap to share feedback and update peer reputation.\n\n{unsubscribe_link}'),
  ('project_update','A project invitation on DevSwap','Hi {candidate_name},\n\nThere is an update to your project invitation: {status}. Sign in to DevSwap to review it.\n\n{unsubscribe_link}')
) as defaults(template_key,subject,body)
where not exists (select 1 from public.email_templates existing where existing.recruiter_id is null and existing.template_key = defaults.template_key);
