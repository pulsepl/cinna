# Testing

## How to run

```bash
cd source/local && npm install && ./stack.sh start      # Postgres 17 + Supabase Auth + gateway + mailbox
cd ../app && npm install && npx tsc --noEmit            # type check
cd .. && VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_ANON_KEY=<SUPABASE_ANON_KEY from local/.env.local> \
         VITE_SITE_URL=http://127.0.0.1:8765 VITE_ENV_NAME=local python3 build.py
(cd site && python3 -m http.server 8765 --bind 127.0.0.1 &)
python3 supabase/tests/test_api.py                       # API + security suite
python3 app/tests/e2e_sprint1.py http://127.0.0.1:8765  # browser end-to-end (Chromium, Playwright)
CINNA_DEFAULT_TEMPLATES=1 ./local/stack.sh start         # (after stopping Auth) Supabase's default emails, as production sends today
python3 app/tests/e2e_default_emails.py http://127.0.0.1:8765
```
The local stack runs the real Supabase Auth server (v2.184, built from `github.com/supabase/auth`) against Postgres 17.12, the same major and minor version as production. The gateway (`local/gateway.mjs`) applies PostgREST's rules for the calls Cinna makes. Each request runs as the caller's database role with the caller's JWT claims, so grants and row-level security are decided by the real database.

## Results: 9 December 2026 (actual runs)

**API and security suite: 11/11 passed** (`supabase/tests/test_api.py`)
- Public API and anonymous limits: no table access, no API key = refused, reserved and brand usernames refused.
- Register → no session until confirmed → confirm by email link → onboard → edit → sign out → sign in on a "new device", everything preserved. The public profile shows only allowed fields; hiding location and going private work.
- Validation: oversized bio, unknown fields, reserved usernames, foreign photo paths, unknown sports, wrong positions, duplicates, bad preferences, withdrawing required consent.
- Age rules: under 16 refused (no account created), missing DOB or consent refused, a 16-year-old is private and can't go public, scouting forced off, hidden from others.
- Cross-account attacks: direct GET, PATCH, POST and DELETE on every table refused; role self-grant refused; internal helpers refused; username theft refused; id smuggling refused; forged JWT refused; admin functions refused.
- No account enumeration (repeat sign-up, reset for an unknown email, wrong password vs unknown email).
- Password reset by email, old password stops working, the link works once, weak passwords refused, "password changed" email sent.
- Sessions listed; sign out everywhere revokes every refresh token.
- Admin requires the role **and** a TOTP-verified session; numbers real; emails masked; suspension blocks writes; can't suspend yourself; admin can't delete their own account; actions audited.
- Data export complete; account deletion removes auth user, profile and consents, frees the username, logs the event, and blocks sign-in and refresh.
- Grants allow-list: exactly 4 anon functions and 19 authenticated functions; no table grants; RLS on every table; every definer function pins `search_path`.

**Browser end-to-end: 14/14 passed** (`app/tests/e2e_sprint1.py`, laptop 1360×900 + phone 390×844)
Validation messages → sign-up → unconfirmed sign-in refused with resend → **confirmation link opened on a different device (phone)** → onboarding on the phone with every step saved (checked in the database) → laptop sign-in shows the same account, edits persist across reload and appear on the phone → public link works signed out, private hides it → sign out, protected pages redirect, sign back in → forgot password by email, new password works and old fails → a second independent athlete registers → two-step verification set up, wrong code refused, right code required at sign-in → Cinna HQ refuses a normal user, shows real counts for the admin, suspension shows the banner and blocks saving, restore, audit entry → data download, account deletion, can't sign in afterwards → old `signin.html`/`?type=business` links forward → no console errors.

**Default email flows (production today): 5/5 passed** (`app/tests/e2e_default_emails.py`)
Same-browser confirmation signs in · confirmation in another browser confirms and asks to sign in · a reused link says it expired · reset in the same browser sets a password · reset in another browser explains what to do.

**Production checks (run in the Supabase SQL editor and browser, 9 Dec 2026)**
- After migrations: RLS on every table, no table grants to `anon`/`authenticated`, anon functions = `can_view_profile_media, get_profile, list_sports, username_available`, 19 authenticated functions, sign-up trigger present, private `profile-media` bucket (5 MB, JPEG/PNG/WebP) with its 4 policies, `postgres` can delete `auth.users` (account deletion works), Postgres 17.12.
- From the live site's origin: `list_sports` 200, username checks correct, `get_my_account` as anonymous 401, direct table reads 401, internal helper 401, email confirmation required.
- Live sign-up page renders and checks usernames against production.

## Not yet tested (honest list)

- **Photo upload to hosted Storage.** The local stack has no Storage service; the bucket and policies are verified on production. First upload to be checked with the founder's account.
- **Real inbox delivery to non-team addresses.** Blocked until custom SMTP.
- **Safari (desktop and iPhone) and Firefox.** The suites run Chromium. Manual check on the founder's iPhone recommended.
- **Load and rate-limit behaviour** of hosted Supabase Auth.
- **Accessibility audit** beyond labelled controls, keyboard focus styles and reduced motion. A screen-reader pass is still needed.
- Brief §39 scenarios for social, events, private events, corporate, motorsport and web↔mobile sync: those features don't exist yet (Sprints 2–7).
