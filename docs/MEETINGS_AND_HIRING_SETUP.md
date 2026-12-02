# Google Meet, hiring, and email setup

DevSwap manages meeting requests, time proposals, participant lists, status, notes, candidate stages, and email records. A confirmed meeting uses Google Calendar to create the event and its Google Meet link; participants join the Meet in a new tab.

## 1. Apply the database migration

From the Supabase SQL Editor, run [`supabase/migrations/202612030007_meetings_pipeline_email.sql`](../supabase/migrations/202612030007_meetings_pipeline_email.sql). It adds the Google Calendar token store, meeting history, role applications, hiring pipeline, editable email templates, automation settings, and transactional email queue. Existing shortlist members are copied into the Sourced pipeline stage.

## 2. Configure Google Calendar OAuth

1. In Google Cloud Console, choose the same project and OAuth web client used by Google sign-in.
2. Enable **Google Calendar API**.
3. Open **APIs & Services → Credentials → OAuth 2.0 Client ID**. Add these Authorized redirect URIs exactly:
   - Local: `http://127.0.0.1:5001/api/integrations/google-calendar/callback`
   - Production: `https://YOUR-VERCEL-DOMAIN/api/integrations/google-calendar/callback`
4. Add **Authorized JavaScript origins** for `http://localhost:5173`, `http://127.0.0.1:5173`, and `https://YOUR-VERCEL-DOMAIN` (origins only; no path).
5. Set the OAuth consent screen to External. During development, add each Google account under **Test users**. For broad public use, publish the consent screen and submit the `calendar.events` scope for Google verification. Google may restrict unverified apps to approved test users.
6. Put the same OAuth web client ID and secret into the environment. The Google OAuth **client secret is server-only**; never use it as a `VITE_` variable.
7. For local OAuth, set `GOOGLE_CALENDAR_REDIRECT_URI` to the local URI above. For Vercel, set it to your production callback URL. The URI must match the Google Cloud client byte-for-byte.

Calendar connection is separate from Google sign-in. Each user who creates a meeting event must connect Calendar in **Profile & settings**. Recruiter interview invitations require the recruiter to have connected Calendar; peer-session requests can be sent first, and the session requester must connect before the other person confirms the time.

## 3. Configure email

1. Create a Resend account and verify a sending domain.
2. Create an API key with sending permission.
3. Set `RESEND_API_KEY` and `EMAIL_FROM`, for example `DevSwap <updates@mail.example.com>`. The sender domain must be verified in Resend.
4. Set a long random `CRON_SECRET`. Vercel uses it to authenticate the scheduled email/reminder worker and DevSwap uses it to sign unsubscribe links.

Resend currently advertises a free allowance of 3,000 emails per month with a 100-per-day limit; confirm the live [Resend pricing page](https://resend.com/pricing) before launch. The implementation uses Resend SMTP through Nodemailer, a Postgres outbox, atomic claiming, idempotency keys, and retry backoff.

## 4. Environment variables

Copy the keys from [`.env.vercel.example`](../.env.vercel.example) into Vercel **Project → Settings → Environment Variables**. Set Production and Preview values intentionally. Use `server/.env.example` as the local server template; the frontend still needs the public Supabase URL and Google client ID from `client/.env.example`. Never commit real `.env` files or secrets.

Minimum server-side variables for these workflows:

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Server-only Supabase secret/service key |
| `GOOGLE_CLIENT_ID` | Google OAuth web client ID |
| `VITE_GOOGLE_CLIENT_ID` | Same public web client ID for Google sign-in in the browser |
| `GOOGLE_CLIENT_SECRET` | Google OAuth web client secret |
| `GOOGLE_CALENDAR_REDIRECT_URI` | Exact callback URI configured in Google Cloud |
| `FRONTEND_URL` | Deployed DevSwap origin, no trailing slash |
| `RESEND_API_KEY` | Resend API key |
| `EMAIL_FROM` | Verified sender, e.g. `DevSwap <updates@mail.example.com>` |
| `CRON_SECRET` | Long random value shared with Vercel Cron |

## 5. Local test with two accounts

1. Apply the migration and start the app with `npm run dev`.
2. Sign in as Student A and Student B in separate browser profiles. Connect Google Calendar for Student A.
3. Student A requests a peer session with a future time. Student B opens **Sessions → Incoming Requests**, accepts or proposes a new time. On confirmation, verify the session shows **Scheduled**, both accounts see the same Meet URL, the organizer receives a Google Calendar event with Student B invited, and `.ics` downloads.
4. Near the scheduled time, verify Join becomes active 10 minutes before start, opens Google Meet in a new tab, and the state can be completed or cancelled from DevSwap.
5. Sign in as a recruiter in another browser profile, connect Calendar, search for a real student, add them to **Hiring pipeline**, create a role, and add ranked matches. Move the candidate across stages, edit scorecard/notes, and schedule an interview. Confirm the student sees the role application and interview.
6. Configure Resend to a verified sender, enable the Vercel Cron, then verify queued email transitions through sent/failed states and meeting reminders are recorded.

## Vercel plan requirement

`vercel.json` schedules the worker every minute so 24-hour and 1-hour reminders can be delivered near their target times. Vercel Hobby cron jobs are limited to daily schedules; this minute schedule requires Vercel Pro or higher. If using Hobby, the Vercel build may reject this cron schedule and reminders cannot be reliably delivered at the requested times. The worker endpoint is `/api/cron` and expects Vercel's `Authorization: Bearer $CRON_SECRET` header.

## Still requires owner setup

- Apply the Supabase migration to the actual project.
- Add production Google redirect URI and complete Google's OAuth verification before unrestricted use.
- Verify the Resend sender domain and set production email credentials.
- Use Vercel Pro for minute-level reminder scheduling.
- Test live account permissions, Google event creation, email delivery, and reminders using two real accounts. These provider-dependent steps cannot be confirmed with placeholder credentials.
