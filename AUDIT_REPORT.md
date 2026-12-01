# DevSwap baseline audit

Date: 2026-12-01  
Scope: repository inventory, local startup, unauthenticated browser flows, read-only API checks, and source tracing. No product code was changed during this baseline audit.

## Runtime observations

- `npm run dev` starts the Vite client at `http://127.0.0.1:5173` and the Express API at `http://localhost:5001` when local network access is allowed.
- Supabase connects successfully. `GET /api/health` returns `200` JSON. `GET /api/stats/platform` returns live aggregate values; at audit time it reported one non-preview student and one completed session.
- The login and registration views render. The browser reports `[GSI_LOGGER]: The given origin is not allowed for the given client ID` while loading the Google button on `127.0.0.1:5173`. The configured Google client IDs in the local client, server, and Vercel env files match. Google sign-in therefore blocks account creation and prevents safe end-to-end testing of authenticated flows.
- Protected API routes return `401` without a session, as expected. Submitting an empty Google credential returns `401`.
- The preview seed script contains six fictional Indian student profiles and six sample projects. Production matching excludes profiles marked as previews. The public platform totals exclude previews, so seeded previews are not live production candidates.
- The public landing/login views emit React Router v6 future-flag warnings. Google Identity Services also logs the origin rejection above; no app JavaScript exception was observed on those views.

## Feature inventory and flow status

Status meanings: **Works** means connected in source and verified in the available unauthenticated/runtime checks; **Half-built** means real pieces exist but the user journey or integration is incomplete; **Broken** means an observed failure blocks the flow; **Missing** means no implementation was found; **Unverified** means OAuth prevents a meaningful live account test.

| Feature / flow | User | Status | Connection and audit notes |
|---|---|---|---|
| Marketing landing page and product navigation | Both | Half-built | Reads aggregate Supabase stats and renders. Header links to `#features` and `#contact` have no matching section IDs; “Leaderboard” points to general growth analytics. |
| Google sign-up and role selection | Both | Broken | Google Identity Services button renders, but the configured local origin is rejected by Google. Client and server IDs match; the authorized-origin configuration still needs correction. |
| Google login and role-specific redirect | Both | Broken | Same OAuth origin blocker. `/login` requires selecting Student or Recruiter first. |
| Password reset | Both | Missing / external | No app password is stored; users authenticate with Google. Account recovery must happen through Google. |
| Session persistence and logout | Both | Unverified | Opaque 30-day server sessions are stored hashed in Supabase; the browser stores the token in local storage and checks `/auth/me` on load. Could not complete a real session because OAuth is blocked. |
| Account role and route protection | Both | Half-built | React routes and server recruiter routes apply role checks. However, Google sign-in updates an existing profile’s role to the newly requested role, so the same Google identity can switch its role on login. |
| Student profile and settings | Student | Implemented / unverified | Profile, college, graduation year, bio, role interests, handles, timezone, and weekly availability save through `/users/me`. No end-to-end authenticated save was possible. |
| Student onboarding | Student | Half-built | A preferences modal can save roles, availability, and handles, but onboarding is not automatically gated or prompted; `isOnboarded` is not used by route protection. Project setup is not part of onboarding. |
| Recruiter/company profile | Recruiter | Implemented / unverified | Name, company, and team bio save through the shared profile API. No authenticated test was possible. |
| GitHub profile sync | Student / recruiter viewers | Half-built | Public GitHub API fetch computes repo and star stats. It does not verify control of the handle; unauthenticated API rate limits can interrupt refresh. |
| LeetCode profile sync | Student / recruiter viewers | Half-built | Uses a public, undocumented GraphQL endpoint for counts and contest data. Availability and rate-limit behavior are not guaranteed; handle ownership is not verified. |
| Codeforces profile sync | Student / recruiter viewers | Half-built | Uses public Codeforces user and submission APIs, capped to the latest 200 submissions for topic/solve counts; handle ownership is not verified. |
| Manual stats entry | Student / recruiter viewers | Implemented / unverified | Self-reported stats are stored and marked as such in recruiter cards/exports. The UI relies on alerts for some errors. |
| Skill score and topic profile | Student / recruiter viewers | Implemented / unverified | Score and topic counts are calculated on the server, persisted in Supabase, and surfaced on the passport and recruiter results. Only some imported platform tags map to the 12 canonical topics. |
| Passport history / growth chart | Student | Half-built | Snapshots and range queries exist; a daily cron runs only in a long-lived process. Vercel serverless invocations do not provide a reliable daily cron lifecycle by themselves. |
| Public/shareable passport and PDF | Student / recruiter viewers | Half-built | Public passport API hides email and availability and includes public projects. “Download PDF” invokes browser print rather than producing a dedicated PDF download. |
| Peer matching and filters | Student | Half-built | Server scores topic complementarity, skill level, and availability; topic and availability filters work in source. Useful real peer choice is limited by current non-preview data. Match cards can fall back to generic shared-practice scores when no complementary topic evidence exists. |
| Session request and scheduling | Student | Half-built | Requests persist with topic exchange, proposed date/time, and status. Server checks date/time but does not verify that the submitted weekday matches the date or that the selected time overlaps both users’ availability. |
| Accept, decline, and reschedule | Student | Half-built | Accept/decline are wired. Server supports reschedule, but the Sessions UI exposes only accept/decline. Acceptance does not create a meeting link. |
| Video conference | Student / recruiter | Half-built | Current room links are generated as Jitsi URLs, not Google Meet. Calendar buttons create a Google Calendar template with the DevSwap room URL; they do not create an event or conference. |
| Collaborative code editor and room | Student | Half-built | Monaco, Yjs, a JavaScript runner, notes, checklist, and timer are present. Local WebSocket behavior is implemented; Vercel function routing and cross-instance state make the production real-time path unreliable. The editor starts with sample code. |
| Complete session and peer rating | Student | Half-built | Completion updates reputation and ratings can be submitted once per participant. A user who leaves after completing cannot reopen the completed room to rate later; the other participant’s completion/rating prompt depends on the real-time path. |
| Notifications | Both | Half-built | Events are stored in Supabase and emitted over Socket.IO. The navbar never loads persisted notifications or calls the mark-read API; opening the dropdown clears only its local unread count. Vercel instances do not share in-memory Socket.IO rooms. |
| Reputation, badges, streaks, gifts | Student | Half-built | Reputation and session/streak progression are persisted and rendered. They are secondary to completed sessions and depend on rating/completion flows; streak check-in is user-triggered. |
| Recruiter talent search and filters | Recruiter | Implemented / unverified | Search supports name/college text, graduation year, score, reputation, roles, topics, verified mentor, and sort. Candidate results include platform data and portfolio-independent passport details. Authenticated filtering could not be exercised. |
| Candidate passport preview | Recruiter | Implemented / unverified | Recruiter cards open a preview with score, platform stats, handles, badges, and topic strengths. A separate public passport URL is also available. |
| Shortlists and CSV export | Recruiter | Implemented / unverified | Create/update/delete, add/remove candidates, and formula-safe CSV export are wired to persisted Supabase data. No saved-search query model or UI exists. |
| Recruiter roles/jobs and interview scheduling | Recruiter / student | Missing | Role interests can be searched, and recruiters can create project briefs. There is no job posting/application pipeline, direct recruiter-to-candidate contact flow, or interview scheduling feature. |
| Recruiter project briefs and matching | Recruiter | Implemented / unverified | Recruiters can publish, pause, close, delete, view portfolio-skill matches/responses, and invite students. Matching is an exact skill-overlap heuristic with a topic bonus. |
| Student portfolio and opportunity feed | Student / recruiter | Implemented / unverified | Student projects persist and appear on public passports; students can express interest and respond to invitations. No recruiter-specific invitation email or direct messaging exists; in-app notifications are the only notification path. |
| Responsive layout and light/dark themes | Both | Half-built | Tailwind responsive classes and global dark overrides exist. Many components use hard-coded light colors and lack dark variants; authentication screens have no visible theme control. A full authenticated mobile/theme review was blocked by OAuth. |
| API errors, loading, empty states, validation | Both | Half-built | Most pages have loaders and empty states; validation exists in several controllers. Some fetch failures only log to console, and profile/rating flows use browser alerts instead of consistent inline/toast feedback. |
| Legacy Mongo model layer | Maintainer | Retained for migration | Mongoose models are referenced only by the one-time Mongo-to-Supabase importer; runtime persistence uses Supabase. The dependency is therefore migration-only, not the active app database. |

## Files and areas inventoried

- Client: `client/src/App.jsx`, pages, shared components, contexts, services, Tailwind/CSS, Vite and client env files.
- API: `api/index.js`, root `vercel.json`, server bootstrap, middleware, routes, controllers, services, env files, preview seed/import scripts, and legacy Mongoose models.
- Data: all three Supabase SQL migrations and the preview/import seed scripts.
- Deployment/security: root, client, and server Vercel/env templates; `.gitignore`; README; Vercel env export script.

## Decisions / external setup still needed

1. Google Cloud must authorize the exact local and production origins for the configured OAuth client; the live GSI error currently blocks authentication. Add `http://127.0.0.1:5173`, `http://localhost:5173`, and the deployed app origin to its authorized JavaScript origins.
2. Automatic Google Meet creation needs Google Calendar API enabled and Calendar event-write consent (`calendar.events`) granted to the account creating the event. Existing Google Identity sign-in returns an ID token only; it does not include Calendar API access. The implementation can request the least required scope during meeting creation and show a clear manual fallback if consent/API creation fails.
3. The repo’s configured Vercel deployment still needs verification: the public `/api/health` had been serving the SPA instead of API JSON. The latest explicit-function routing commit is in GitHub `main`, but no live deploy of it has yet been observed.
