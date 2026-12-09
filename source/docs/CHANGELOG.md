# Changelog

## 9 December 2026: Phase VII, Sprint 1 ("Bring Cinna to life")
- **Backend:** Supabase project `cinna` created (free plan, Canada Central). Four migrations applied: identity foundation, account API, Cinna HQ API, profile media storage. Auth configured: site and redirect URLs, confirm email, secure email change, 10-character minimum, TOTP.
- **Web app** at `/app` (React + TypeScript): sign-up with username check, date of birth (16+) and consent records; email confirmation that works across devices; sign-in with optional two-step verification; forgot and reset password (signs out other devices); onboarding; athlete dashboard; profile with public link and privacy controls; edit profile with photo and cover upload; settings (email, username, password, two-step, devices, privacy, marketing email, data export, account deletion); Cinna HQ for staff.
- **Website:** "Sign in" and "Get started" open the app; `signin.html`/`signup.html` forward to it; new About page; the business section is honest about timing.
- **Tests:** a local copy of the backend (Postgres 17 + Supabase Auth) with an 11-case API and security suite, a 14-step browser end-to-end suite and 5 default-email flows. All passing.
- **Docs:** MISSION, ARCHITECTURE, DATABASE_SCHEMA, API_CONTRACTS, IMPLEMENTATION_TRACKER, SECURITY, DEPLOYMENT, TESTING, CHANGELOG, LEGAL_READINESS.
- The never-deployed draft schema moved to `supabase/drafts/` for reuse in Sprint 3.

## 9 December 2026: Phase VI (Motorsport)
- `motorsport.html`: 8 verified Ontario venues with filters, a no-affiliation and illustrative-photo notice, and a "closed courses only" section. Motorsport added to the nav, footer and home sport picker.

## 8–9 December 2026: Phases II–V (website and app)
- Rebrand to Cinna (c1nna, "The world plays together."), official logo across app and site; Star Status in the app (Bronze/Silver/Gold/Platinum, check-in codes, host confirmation).
- Website on GitHub Pages; the cinematic one-camera scroll journey with map hand-off, then a visual upgrade (day-to-dusk lighting, sky, shadows, bloom); a less skippable experience on phones.
- Phase IV readiness package (audit, trademark knock-out search, filing brief, IP register, compliance checklist), kept as a private Claude Doc.
- iPhone builds 202612082205, 202612090136 and 202612090210 shipped to TestFlight (internal Team group).
