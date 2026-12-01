# DevSwap meetings setup

DevSwap uses private Daily video rooms. The Daily key and code runner settings belong on the server only.

## 1. Apply the database migration

In Supabase, open **SQL Editor**, paste and run [`supabase/migrations/202612020005_in_app_meetings.sql`](supabase/migrations/202612020005_in_app_meetings.sql). This adds private meeting notes and chat storage and the Daily room fields used by accepted sessions and interviews.

## 2. Configure local development

Copy `server/.env.example` to `server/.env`, then set:

- `DAILY_API_KEY`: Create a Daily account and copy the API key from its developer settings. Keep this value server-side.
- `JUDGE0_API_URL`: Defaults to `https://ce.judge0.com`. This community endpoint can have rate limits or availability changes. For predictable use, configure a Judge0-compatible host and set its URL and optional token.
- Existing Supabase and Google login values in that file remain required for the app.

Restart the server after changing environment values. Do not add `DAILY_API_KEY` or `JUDGE0_API_KEY` to the client env or any `VITE_*` variable.

## 3. Configure Vercel when you deploy

Add `DAILY_API_KEY`, `JUDGE0_API_URL`, and (if needed) `JUDGE0_API_KEY` to the Vercel project's **Environment Variables** for Production and Preview as appropriate. Keep them server variables; do not use the `VITE_` prefix. The existing Supabase and Google login variables are still needed. Redeploy after changing values so the server function receives them.

The app no longer requests Google Calendar access to create meeting links. Google OAuth is still used for sign-in only.

## 4. Verify a live meeting with two people

1. Start the local app with `npm run dev` and sign in as two different accounts in separate browser profiles.
2. Create a peer session request, accept it as the other student, then open the accepted session from both accounts.
3. Check camera/mic preview and device selection before joining; test mute, camera, screen share, chat, shared notes, personal notes, code editing, and feedback after ending the session.
4. For interview testing, send an invite from a recruiter account, accept it as the student, and open the same interview from both accounts.

Daily's free plan includes 10,000 participant-minutes per month; usage beyond the free amount is billed. Check current Daily pricing before opening the app to broader traffic. The public Judge0 CE endpoint is suitable for evaluation only and does not provide an availability guarantee.
