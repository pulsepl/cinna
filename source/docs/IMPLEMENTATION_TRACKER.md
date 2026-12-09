# Implementation tracker

Status as of 9 December 2026. ✅ working and tested · 🟡 partly done · ⏳ not started · ⛔ blocked (the blocker is named).

## 1 · Audit of what existed before Phase VII

| Area | Finding | Status after Sprint 1 |
|---|---|---|
| Website (GitHub Pages) | Static pages from `build.py`. The cinematic home journey, Discover map (7 real Toronto parks), Motorsport venues (8 verified Ontario venues), Business, Competitions and Help pages work as front-end pages. | Kept as is. |
| Website sign-in / sign-up | **Disabled forms. No accounts existed.** | ✅ Replaced by the real app at `/app`. The old pages forward there. |
| Website sample content | Labelled samples: games in the home sport picker ("Sample games while Cinna is in beta"), three "Sample business" venues on Discover, a sample bracket on Competitions, a sample business dashboard. | 🟡 Still labelled samples. **Founder decision:** remove them now, or replace them with real data in Sprints 3–4. |
| iPhone app | SwiftUI, full game loop (discover, join, host, chat, profiles, Star Status) on **local demo data in a JSON file on the device**. Sign-in buttons disabled. Shipped to TestFlight. | ⏳ Sprint 5 connects it. Contracts are in API_CONTRACTS.md. |
| Database | `supabase/migrations/0001_core_schema.sql` on the Mac. **Written, never deployed.** | Moved to `supabase/drafts/`. Its event logic will be reused in Sprint 3. |
| Authentication providers | None configured. | ✅ Supabase Auth (email + password + TOTP). Apple and Google sign-in ⏳. |
| APIs | None. | ✅ 19 Postgres functions (see API_CONTRACTS.md). |
| Environment variables / credentials | None existed. | ✅ Public config in `cinna.config.json`. No secrets anywhere in the repo. |
| Security policies | None. | ✅ RLS on all tables, grants allow-list test, admin MFA, audit log. |

## 2 · Sprints

### Sprint 1: Bring Cinna to life 🟡 (code complete; email delivery blocked)
Acceptance: *a real user can visit the website, create an account, sign in, edit their profile, sign out and return later with all information preserved.*

| Item | Status |
|---|---|
| Codebase audit | ✅ (above) |
| Production database foundation | ✅ 4 migrations applied to production. Grants and RLS verified on production. |
| Athlete registration (name, email, password, DOB 16+, unique username, consents) | ✅ |
| Athlete sign-in | ✅ |
| Email verification | ✅ works. ⛔ **Delivers only to the Supabase team's address (stefondgk@gmail.com) until a custom email sender is set up** (needs a domain; see DEPLOYMENT.md). |
| Password recovery | ✅ (same email limitation) |
| Persistent sessions, sign out, sign out of other devices or everywhere | ✅ |
| Athlete onboarding (photo, sports, area, availability, goals, profile) | ✅ |
| Editable athlete profiles, public profile links, visibility controls | ✅ |
| Profile photos and covers (private bucket, signed links, location data stripped) | 🟡 built, bucket and policies live. Uploads not yet run against hosted Storage (the local stack has no Storage). First real upload to be checked with the founder's account. |
| Protected athlete dashboard with sidebar, search, notifications and create (the last three marked "coming") | ✅ |
| Account settings: email, username, password, two-step verification, sessions, privacy, marketing consent, data export, account deletion | ✅ |
| Functional website navigation (Sign in, Get started, About, forwarding pages) | ✅ |
| Basic administrative access (Cinna HQ: role + second factor, live numbers, account search, suspension, audit log) | ✅ (founder's admin role is granted after his first sign-in) |
| Corporate registration | ⏳ Sprint 4. The "Business" tab explains what's coming. |
| Sign in with Apple / Google | ⏳ Needs Apple Services ID + key and a Google OAuth client, both from the founder's accounts. |

### Sprint 2: Create the real network ⏳
Acceptance: *two independently registered users can discover each other, become friends, communicate and view authorized profile information.*
Athlete search · friend requests and friendships · follows (with requests for private profiles) · blocking, muting and reporting · direct and group messaging (Realtime) · posts · notifications (in-app, then email, then push) · "connections only" profiles become real. **Blocked on:** custom SMTP, for notification email and so testers can sign up.

### Sprint 3: Real sporting participation ⏳
Facilities (PostGIS) · event creation and discovery · map · registration with capacity, waitlists and approvals · private, invite-only and confidential events with invitation tokens · event chats · check-in codes and host-confirmed attendance · completion · North Star metric goes live · Star Status counts verified games.

### Sprint 4: Corporate infrastructure ⏳
Organizations · business sign-up on the same identity · venue claims with admin verification · locations · staff roles and permissions · business events · business analytics.

### Sprint 5: Connect the iPhone app ⏳
supabase-swift with Keychain sessions · sign-in · profile and settings sync · social and messaging sync · events sync · push notifications (needs an APNs key from the Apple developer account) · demo data removed.

### Sprint 6: Athletic performance ⏳
Sport-specific stat definitions · scorekeeping · submissions with source and verification · disputes and corrections · career aggregates · personal records · performance dashboard · Star Status ledger.

### Sprint 7: Motorsport ⏳
Garage (no VIN or plates required) · Cars & Coffee and private automotive events · clubs · track facility profiles · driver statistics · closed courses only.

### Sprint 8: Headquarters and launch ⏳
Full HQ (verification reviews, moderation queues, support cases, partnership CRM) · product analytics (first-party) · waitlist and ambassador tools · private beta tools.

### Sprint 9: Advanced ecosystem ⏳ (each item gated)
Cinna Scout (verified credentials, safeguarding, legal review first; off for minors) · combines and ratings · tournaments and free fantasy · wearables (Apple Health via HealthKit in the app only, WHOOP, Strava, Garmin after API approvals) · motorsport telemetry · bookings and payments (Stripe test mode, live only after approval).

## 3 · Open decisions for the founder

1. **Email sender:** buy the domain now (recommended; unlocks real addresses and Resend's free tier), or use a Gmail app password as a stopgap. See DEPLOYMENT.md.
2. **Minimum age:** set to 16 for launch. Lowering it to 13 needs a parental-consent design and legal advice (Quebec's Law 25 requires parental consent under 14).
3. **"The Athletic Network":** keep off the public site until a trademark agent clears it.
4. **Labelled sample games and businesses** on the public site: remove now or keep until real data exists.
5. **Staging project:** create the second free Supabase project before Sprint 3.
6. **Supabase Pro ($25 USD/month)** before inviting real users at scale: no pausing after a week of inactivity, daily backups.

## 4 · Continuation plan (start here next session)

1. Confirm the founder's account exists, then grant `platform_admin` (DEPLOYMENT.md, "Make an admin") and check his photo upload works on hosted Storage.
2. Once the domain is bought: set up Resend → Supabase custom SMTP, paste `supabase/templates/*.html` into Authentication → Emails, then run the email flows on production with two real inboxes.
3. Start Sprint 2 with the `friendships`/`follows`/`blocks`/`reports` migration plus tests, then messaging.
