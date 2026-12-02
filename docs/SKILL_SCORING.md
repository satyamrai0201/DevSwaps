# Skill Passport scoring

All scoring weights and implementation live in `server/services/skillScoreService.js`.

## Independent source scores

Each connected, publicly fetched source receives its own score from 0–100. Missing sources are excluded; self-reported platform numbers do not count as verified scores.

| Source | Signal | Weight |
|---|---|---:|
| GitHub | Activity recency | 30% |
| GitHub | Contribution consistency across active months | 25% |
| GitHub | Project depth and quality | 30% |
| GitHub | Public repository evidence | 15% |
| LeetCode | Recent accepted-solve activity | 24% |
| LeetCode | Consistency across recent activity months | 20% |
| LeetCode | Difficulty-weighted solved problems | 36% |
| LeetCode | Contest rating | 8% |
| LeetCode | Public profile evidence | 12% |
| Project | Description quality | 20% |
| Project | Technology stack | 18% |
| Project | README evidence | 18% |
| Project | Live demo | 14% |
| Project | Commit history and recency | 24% |
| Project | Stars and forks | 6% |

For each source, missing activity signals score zero within that source. The source must be connected for its score to be included. GitHub repository evidence is cached for one hour; LeetCode's public GraphQL response is cached for one hour.

## Overall score

Named source weights are GitHub `0.40`, LeetCode `0.35`, and Projects `0.25`. The highest available source score anchors the overall score. Every other available source adds a corroboration bonus of `source score × source weight × 15%`. The result is rounded and capped at 100. A missing source is never averaged as zero. Adding a source therefore either preserves or raises the score; it cannot reduce it. A future refresh can still change an individual source score as its activity recency changes.

Confidence is **Low** with one available evidence source, **Medium** with two, and **High** with three. Verified coverage counts GitHub, LeetCode, and a project with a fetched public GitHub evidence record; manually added projects contribute to the project score and confidence, but not verified coverage.

## Project evidence and skills

Public GitHub repositories contribute descriptions, detected stack/topics, README availability/content, recent commits, last push date, stars, forks, and live homepage. A manually added portfolio project with a GitHub repository URL is enriched from the public GitHub API. If GitHub is unavailable, saving the project falls back to user-entered details. Non-GitHub portfolio projects use the fields the student supplied.

Project skill suggestions are extracted from project titles, descriptions, README content, technology tags, and GitHub topics. Skills appearing in multiple projects are suggested as teaching strengths. Role goals that are not evidenced by the project portfolio become learning suggestions. Students can confirm or remove suggested teaching skills from the Skill Passport; confirmed skills are included in peer matching. Match cards explain relevant skill overlaps and project evidence.

## Applying the schema and recalculating existing records

Apply `supabase/migrations/202612040008_remove_codeforces_project_scoring.sql` in the Supabase SQL Editor. It preserves rows, removes legacy profile/passport JSON keys, and adds project scoring, skill confirmation, and score breakdown fields. After the migration succeeds, from the `server` directory run:

```sh
npm run recompute:scores
```

The script updates existing passport scores and project breakdowns using the same service as normal refreshes. Do not deploy the new application code before applying the migration; the passport and project write paths use the new columns.
