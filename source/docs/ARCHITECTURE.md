# Architecture

Last updated 9 December 2026 (Phase VII, Sprint 1).

## The shape of the system

```
                         ┌──────────────────────────────── Supabase project "cinna" (Canada Central) ─┐
 Website (GitHub Pages)  │                                                                              │
 ├─ marketing pages ─────┤   Supabase Auth ── accounts, email links, sessions, two-step verification    │
 └─ /app (React app) ────┼─▶ Data API (PostgREST) ── /rest/v1/rpc/<function> ──▶ Postgres 17           │
                         │                                                       ├─ tables (RLS on)     │
 iPhone app (SwiftUI)  ──┼─▶ same Auth + same functions (Sprint 5)               ├─ API functions       │
                         │   Storage ── private "profile-media" bucket, signed URLs└─ audit log          │
                         └──────────────────────────────────────────────────────────────────────────────┘
```

- **One backend.** The website and the iPhone app talk to the same Supabase project. Neither depends on the other: the app never scrapes the website, and the website never calls the app.
- **Business logic lives in the database.** Every operation the apps can perform is a Postgres function (`get_my_account`, `update_my_profile`, `admin_overview`…). Each function validates input, works out who is calling from the verified token, and enforces permissions, so web and iOS get identical rules without duplicating code. The apps hold no privileges on any table: they can only call the functions they're granted.
- **Row-level security everywhere.** Every table has RLS on. Owner-only policies are a second line of defence for when Realtime arrives (Sprint 2), which needs direct table reads.
- **Secure by default.** New tables and functions are private until a migration grants them. An automated test (`supabase/tests/test_api.py → test_database_grants_match_the_allowlist`) fails if anything is exposed that isn't on the allow-list.

## Why these technologies

| Decision | Reason | Revisit when |
|---|---|---|
| **Supabase** (Postgres + Auth + Storage + Realtime) | Proven sign-up, verification, reset, MFA and sessions, built by a team whose whole job is this. The brief rules out custom password storage. Postgres RLS enforces privacy at the data layer. Free tier now, about $25/month at launch. | Never likely; it scales to millions of users. |
| **Postgres functions as the API** (PostgREST RPC) | One place for rules, shared by web and iOS; stable, versionable contracts; no ad-hoc table querying for attackers. | If logic needs external calls (payments, push), add Supabase Edge Functions beside it. |
| **Static site on GitHub Pages + React app at `/app`** | Free, already hosting the approved cinematic site, nothing to operate. Supabase handles all server work. | When we need server-rendered pages or httpOnly session cookies: move `/app` to Next.js on Vercel, reusing the same components and API (see SECURITY.md, "Known gaps"). |
| **Vite + React + TypeScript** | Typed models shared across the app, fast builds, mainstream for future hires. | No reason to. |
| **SwiftUI iOS app** (existing) | Approved native design. Connects through `supabase-swift` with tokens in the Keychain (Sprint 5). | No reason to. |

The brief's suggested Next.js was evaluated. A server isn't needed yet, the free host already works, and Next.js would add a second deployment platform and account before it's needed. The `/app` code is plain React and moves to Next.js unchanged when the time comes.

## Repository layout (`pulsepl/cinna`)

```
/                       the built website, served by GitHub Pages (generated; don't edit by hand)
/app/                   the built web app (generated)
/source/build.py        builds the marketing pages and runs the web app build
/source/assets/         marketing site assets (cinematic journey, vendored Three.js and MapLibre)
/source/app/            web app source: src/lib (Supabase client, API, session), src/pages, src/ui, tests/
/source/supabase/       migrations/ (applied in order), templates/ (auth emails), tests/ (API + security suite), drafts/
/source/local/          a private copy of the backend for development and tests (Postgres + Supabase Auth + gateway + mailbox)
/source/docs/           these documents
/source/cinna.config.json   public client config (project URL + publishable key); never a secret key
```

The iPhone app lives on the founder's Mac in `~/Claude/Site1Sports` (Xcode project, not yet in git). Moving it into a private repository is on the tracker.

## Environments

| Environment | What it is | Data |
|---|---|---|
| **Local** | `source/local/stack.sh start`: Postgres 17, Supabase Auth v2.184 built from source, a gateway that enforces PostgREST semantics, and a mailbox that catches every email. The test suites run here. | Throwaway test accounts only. |
| **Production** | Supabase project `zqgklsmypsbnketzvukg` (`cinna`, Canada Central, free plan) + https://pulsepl.github.io/cinna | Real accounts. |
| **Staging** | Not created yet. The free plan allows a second project. Recommended before Sprint 3 so destructive tests never touch production. | — |

## Data flow examples

**Sign-up.** The browser calls Supabase Auth `signUp` with name, username, date of birth and consent versions as metadata. Auth creates the user, and the `on_auth_user_created` trigger creates the profile, private record, preferences and consent records in the same transaction (or rejects the sign-up if the person is under 16). Auth emails the confirmation link. Opening it (on any device) confirms the email and signs in.

**Editing a profile.** The browser calls `rpc/update_my_profile` with the user's token. Postgres verifies the token, runs the function as its owner, finds the caller with `auth.uid()`, validates every field, writes, and returns the whole account. The other device fetches the account again when its page opens or the tab regains focus. Realtime push arrives in Sprint 2.

**Profile photos.** The browser redraws the photo on a canvas (stripping EXIF and GPS), uploads to `profile-media/<user id>/…`, then points the profile at it. Viewers receive one-hour signed links, issued only if `can_view_profile_media` allows them to see that profile.

## What's next architecturally

- **Sprint 2:** friendships, follows, blocks and reports, then conversations and messages with Realtime. Private channels are authorized by RLS on `realtime.messages`, and the `notifications` table plus delivery jobs follow.
- **Sprint 3:** PostGIS for places and events, `join_event`/`leave_event` as transactional functions (from `supabase/drafts/0001_core_schema_v0.sql`), and invitation tokens.
- **Sprint 5:** the iOS app swaps `AppStore`'s local JSON snapshot for the same RPC calls. See API_CONTRACTS.md, "iOS integration".
- **Payments (Sprint 9):** Stripe Connect in test mode via Edge Functions holding the secret key. Never enabled live without approval.
