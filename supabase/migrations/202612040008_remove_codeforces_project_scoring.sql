-- Backwards-compatible cleanup: safely drop legacy Codeforces JSON keys while
-- retaining all profile and passport rows and every remaining field.
alter table public.profiles
  alter column handles set default '{"github":"","leetcode":""}'::jsonb,
  add column if not exists confirmed_skills text[] not null default '{}';

update public.profiles set handles = coalesce(handles, '{}'::jsonb) - 'codeforces'
where coalesce(handles, '{}'::jsonb) ? 'codeforces';

alter table public.passports
  add column if not exists score_breakdown jsonb not null default '{}'::jsonb,
  add column if not exists skill_suggestions jsonb not null default '{"canTeach":[],"wantToLearn":[],"all":[]}'::jsonb;

update public.passports
set platform_stats = coalesce(platform_stats, '{}'::jsonb) - 'codeforces',
    sub_scores = coalesce(sub_scores, '{}'::jsonb) - 'codeforces'
where coalesce(platform_stats, '{}'::jsonb) ? 'codeforces'
   or coalesce(sub_scores, '{}'::jsonb) ? 'codeforces';

alter table public.student_projects
  add column if not exists score integer not null default 0 check (score between 0 and 100),
  add column if not exists score_breakdown jsonb not null default '{}'::jsonb,
  add column if not exists extracted_skills text[] not null default '{}',
  add column if not exists github_evidence jsonb not null default '{}'::jsonb;

-- Recompute all stored passports on the next authenticated sync. Keep prior
-- scores and source snapshots intact until that safe refresh occurs.
