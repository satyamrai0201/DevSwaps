# DevSwap

DevSwap helps computer science students verify coding skills, find peer teachers, and practice together. Recruiters can search public Skill Passports and organize candidate shortlists.

## Stack

- React, Vite, Tailwind CSS, Framer Motion, Recharts
- Express, Socket.IO, Yjs, and Jitsi Meet
- Google Identity Services and Supabase Postgres
- GitHub, LeetCode, and Codeforces public profile data

## Local development

1. Create a Supabase project. In the SQL Editor, run [`supabase/migrations/202611290001_initial_schema.sql`](supabase/migrations/202611290001_initial_schema.sql), [`supabase/migrations/202611290002_google_direct_sessions.sql`](supabase/migrations/202611290002_google_direct_sessions.sql), and [`supabase/migrations/202611300003_growth_and_projects.sql`](supabase/migrations/202611300003_growth_and_projects.sql) in order.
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

For Vercel, copy `.env.vercel.example` to `.env.vercel` and fill in these two browser values:

```text
VITE_GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
VITE_API_URL=https://your-api-host.example.com/api
```

After linking this repository to the correct Vercel project with `vercel link`, run `bash scripts/import-vercel-env.sh` to add both values to Production in one command. Pass a different env file and target (`preview` or `development`) as arguments when needed. This only adds environment variables; it does not deploy. `.env.vercel` stays local and ignored by Git; `.env.vercel.example` is the committed template.

The Google Client ID is public. Never add `SUPABASE_SECRET_KEY` to Vercel or any `VITE_*` variable.

The Express API and Yjs WebSocket server need a persistent Node host. Set all four values from `server/.env.example` in that host's private environment settings. `FRONTEND_URL` means the exact website origin allowed to call the API. Supabase is used only as the private Postgres database; Google sign-in is handled directly by the app.

## Product areas

- Skill Passport: platform sync, self-reported stats, topic strengths, and historical snapshots
- Peer matching: reciprocal topic coverage, level, and availability
- Sessions: requests, private collaborative rooms, shared notes, and peer ratings
- Recruiter workspace: public candidate filters, shortlists, and spreadsheet-safe CSV export
- Realtime: authenticated Socket.IO notifications and participant-only Yjs sessions

Build the client with `npm run build`. Google sign-in creates a random opaque app session stored hashed in Supabase; no app JWT signing secret is needed. Do not commit `.env` files or server secrets.
