alter table public.session_requests
  drop column if exists daily_room_name,
  drop column if exists daily_room_url,
  drop column if exists meeting_expires_at;

alter table public.recruiter_interviews
  drop column if exists daily_room_name,
  drop column if exists daily_room_url,
  drop column if exists meeting_expires_at;
