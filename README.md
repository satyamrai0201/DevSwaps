# DevSwap

**Show what you know. Grow with your peers.**

DevSwap brings source-linked coding profiles, peer learning sessions, student projects, and early-career hiring into one place. Students build a useful Skill Passport and learn from peers; recruiters compare public profile signals and project work when discovering candidates.

## Stack

- React, Vite, Tailwind CSS, Framer Motion, Recharts
- Express, Socket.IO, Yjs, and Google Meet
- Google Identity Services and Supabase Postgres
- GitHub and LeetCode public profile data

## Local development

1. Create a Supabase project. In the SQL Editor, run unapplied migrations in order from `supabase/migrations`, including the latest cleanup and project-scoring migration.
2. In Google Cloud, create a Web application OAuth client. Add your local app origin `http://127.0.0.1:5173` and deployed frontend origin under **Authorized JavaScript origins**. This app signs in with Google's popup credential flow, so it does not use the old Supabase callback URL or need a Google client secret. In Supabase Authentication → Providers, disable Google; Supabase is now only the database.
3. Copy `server/.env.example` to `server/.env`. Fill in the Supabase project URL, its server-only secret key, and your Google Client ID. Leave `FRONTEND_URL` as localhost for local development.
4. Copy `client/.env.example` to `client/.env` and put the same Google Client ID in it. The Client ID is public; do not put a Google Client Secret in the client file.
5. Install dependencies and start both services:

   ```sh
   npm install
   cd server && npm install
   cd ../client && npm install
   cd ..
   npm run dev
   ```

   Client: `http://127.0.0.1:5173`  
   API: `http://127.0.0.1:5001/api/health`

## Import existing records

The non-destructive importer copies profiles, passports, snapshots, sessions, ratings, shortlists, and notifications from the previous MongoDB database to Supabase. For this one-time import only, run with the old database URI:

```sh
LEGACY_MONGODB_URI='mongodb://your-old-database-uri' npm run migrate:legacy
```

It assigns stable profile IDs, preserves existing related records, and can be rerun safely. Imported users sign in with Google using the same email address as their old profile. The importer does not modify or delete the source database.

## Environment variables and deployment

For local development, use `server/.env` and `client/.env`. Their `.example` templates are safe to commit; real `.env` files are ignored by Git.

### Deploy the complete app on Vercel

The root `vercel.json` builds the Vite client, serves the Express API as a Vercel Function, and routes the Socket.IO and Yjs WebSocket endpoints through that function. Deploy this as one Vercel project:

1. In Vercel, choose **Add New → Project** and import `satyamrai0201/DevSwaps`.
2. Keep the **Root Directory** at the repository root (`.`), not `client`. Let the checked-in `vercel.json` control install, build, output, and API routing.
3. Add these three variables under **Settings → Environment Variables** for **Production**:

   - `SUPABASE_URL` — Supabase project URL
   - `SUPABASE_SECRET_KEY` — Supabase server secret key
   - `GOOGLE_CLIENT_ID` — Google OAuth Web client ID

   Vercel provides the deployed origin automatically. The API and frontend use the same origin, so leave `VITE_API_URL` and `FRONTEND_URL` unset. The Google Client ID is public and is intentionally included in the browser build; never use a Google Client Secret or expose `SUPABASE_SECRET_KEY` through a `VITE_*` variable.
4. Select **Deploy**. Add the resulting `https://<project>.vercel.app` origin to the Google OAuth client's **Authorized JavaScript origins**. This app uses Google's popup sign-in flow, so no redirect URI is needed.
5. Check `https://<project>.vercel.app/api/health`, then test Google sign-in and the student/recruiter flows.

Supabase remains the database service; it is not an additional app hosting platform. Vercel WebSocket support is currently in public beta. Connections have a maximum duration and reconnect; Yjs room state is in function memory, so use a shared realtime store before scaling concurrent collaboration across multiple function instances.

## Product areas

- Skill Passport: GitHub and LeetCode sync, project evidence, topic strengths, and historical snapshots
- Peer matching: reciprocal topic coverage, level, and availability
- Sessions: requests, private collaborative rooms, shared notes, and peer ratings
- Recruiter workspace: public candidate filters, shortlists, and spreadsheet-safe CSV export
- Realtime: authenticated Socket.IO notifications and participant-only Yjs sessions

## Skill Score

The scoring formula and named signal weights live in [`server/services/skillScoreService.js`](server/services/skillScoreService.js). GitHub, LeetCode, and portfolio projects receive independent scores using available evidence. Overall score uses the strongest source plus a small corroboration contribution from other connected sources, so connecting another source never reduces the score. Verified coverage and evidence confidence are separate indicators. After applying the latest schema migration, recalculate existing records with `cd server && npm run recompute:scores`.

See [`docs/SKILL_SCORING.md`](docs/SKILL_SCORING.md) for the formula, project signals, migration, and score-recalculation steps. Apply the latest migration before deploying code that writes the new score, project, and confirmed-skill fields.

## Brand

- Tagline: **Show what you know. Grow with your peers.**
- Description: **Source-linked coding profiles, peer learning sessions, and early-career discovery in one place.**
- Brand brief and design direction: [`BRAND_BRIEF.md`](BRAND_BRIEF.md)

Build the client with `npm run build`. Google sign-in creates a random opaque app session stored hashed in Supabase; no app JWT signing secret is needed. Do not commit `.env` files or server secrets.
