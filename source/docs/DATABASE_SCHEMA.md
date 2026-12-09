# Database schema

Postgres 17 on Supabase (project `cinna`, Canada Central). Migrations live in `source/supabase/migrations/` and are applied in filename order. Production was migrated on 9 December 2026 through the SQL editor, after each file's SHA-256 matched the committed version.

## Conventions

- **IDs:** `uuid` primary keys. People are identified by `auth.users.id`, and every profile row shares that id.
- **Time:** `timestamptz` everywhere. `created_at`/`updated_at` maintained by `public.touch_updated_at()`.
- **RLS on every table.** Policies are owner-only "second line of defence"; access is granted through functions.
- **Private by default.** Migration 1 removes Supabase's default grants (`alter default privileges … revoke`). A new table or function is invisible to `anon`/`authenticated` until a migration grants it.
- **API functions** are `security definer`, `set search_path = ''` (every name fully qualified), derive the caller from `auth.uid()` and raise stable error codes (`message` = machine code, `hint` = detail, `PTxxx` sets the HTTP status).
- **No demo data in production.** `sports` is reference data. Test accounts exist only in the local stack.
- **Changing a migration that's already applied:** never. Add a new one.
- **Deleting people:** deleting the `auth.users` row cascades to everything they own. The audit log keeps the event without a foreign key.

## Implemented (Sprint 1)

| Table | Purpose | Key columns and rules |
|---|---|---|
| `sports` | Reference list of 24 sports | `id` (`basketball`…), `category`, `positions[]` (valid positions per sport) |
| `profiles` | One Cinna identity per person | `username` (unique, `^[a-z0-9_]{3,24}$`, not only digits, not reserved), names, `display_name`, `bio` (≤300), `location_label` (general area text, never coordinates), `avatar_path`/`cover_path` (must sit in the person's own folder), `visibility` (`public`/`network`/`private`), `show_location`, `status` (`active`/`restricted`/`suspended`), `onboarded_at`, `username_changed_at` |
| `account_private` | Only the account holder sees this | `date_of_birth` (never shown on profiles), `signup_source`, `marketing_email` |
| `consent_records` | Append-only consent history | `kind` (`terms`/`privacy`/`community_guidelines`/`marketing_email`), `version`, `granted`, `source`, `recorded_at` |
| `athlete_sports` | Sports per athlete | `skill_level` (`new`…`elite`), `positions[]` (≤4, must belong to the sport), one `is_primary` per athlete |
| `athlete_preferences` | What the athlete is looking for | `availability[]` (6 weekday/weekend slots), `play_styles[]`, `travel_km` (1–200), `competitive_level`, `motorsport_interests[]`, `recruitment_preference` (`not_now`/`open_later`; forced `not_now` for minors) |
| `user_roles` | Platform staff roles | `platform_admin`, `platform_moderator`, `platform_support`; `granted_by`, `granted_at`. Never self-assigned. |
| `audit_log` | Security trail | `actor_id`, `action` (e.g. `admin.account_status_changed`), `target_type`, `target_id`, `detail` |
| `storage.buckets: profile-media` | Profile photos and covers | Private, 5 MB, JPEG/PNG/WebP. Paths `<user id>/<file>`. |

**Triggers.** `on_auth_user_created` (after insert on `auth.users`) creates the profile, private record, preferences and consent records. It rejects email sign-ups without a date of birth or consent, and anyone under `min_signup_age()` (16).

**Minors (under 18).** Profiles start private and can't be made public, `get_profile` never returns them to other people, and scouting stays off.

## Planned entities by sprint

These are designed in outline here and get their own migrations, tests and docs when they're built. None exist yet.

| Sprint | Domain | Tables |
|---|---|---|
| 2 | Social network | `friendships` (requested/accepted, mutual), `follows`, `follow_requests` (for private profiles), `blocks`, `mutes`, `reports`, `posts`, `post_media`, `comments`, `reactions`, `saved_posts`, `mentions` |
| 2 | Communication | `conversations` (direct/group/event/club/team), `conversation_members` (role, last_read_at), `messages` (reply_to, edited_at, deleted_at), `message_attachments`, `notifications`, `notification_preferences`, `push_tokens` |
| 3 | Sporting infrastructure | `facilities` (PostGIS point, verification status, community-managed vs official), `facility_sports`, `events` (lifecycle `draft→published→in_progress→completed` / `cancelled`; privacy `public`/`approval`/`friends`/`club`/`group`/`invite_only`/`confidential`; capacity, price, recurrence), `event_participants` (`confirmed`/`waitlisted`/`pending`/`declined`/`withdrawn`/`removed`), `event_invitations` (non-transferable token, expiry, revoked_at), `attendance` (check-in code window, host confirmation), `clubs`, `club_memberships` |
| 4 | Business | `organizations` (verification state), `organization_members` (owner/admin/location manager/event organizer/scorekeeper/marketing/recruitment/staff), `organization_locations`, `facility_claims` (evidence, review, decision), `bookings` (Sprint 9) |
| 6 | Performance | `matches`, `teams`, `rosters`, `stat_definitions` (per sport, configurable), `stat_events` (scorekeeper actions), `stat_submissions` (source: self/participant-confirmed/scorekeeper/organization/device; verification status), `result_confirmations`, `result_disputes`, `career_aggregates` (recomputed on correction), `personal_records`, `goals`, `star_status_ledger` (auditable, anti-fraud) |
| 7 | Motorsport | `vehicles` (make, model, year, nickname; no VIN or plate required, per-vehicle visibility), `vehicle_mods`, `build_entries`, `track_configurations`, `driving_sessions`, `lap_records` (source + verification), `motorsport_results`, `telemetry_imports` |
| 8 | Operations | `support_cases`, `moderation_actions`, `verification_reviews`, `analytics_events` (first-party, no ad pixels), `background_jobs` |
| 9 | Competitions, recruitment, payments | `competitions`, `competition_registrations`, `brackets`, `standings`, `fantasy_leagues`/`rosters`/`scoring_rules` (free to play), `recruitment_profiles`, `opportunities`, `opportunity_invitations`, `scout_shortlists`, `evaluation_notes` (restricted), `payments`/`refunds`/`subscriptions` (Stripe test mode first) |

`supabase/drafts/0001_core_schema_v0.sql` is the earlier, never-deployed draft for events, sites, chat and friendships. Sprint 2 and 3 migrations will reuse its event join, leave and waitlist logic, rewritten to these conventions.
