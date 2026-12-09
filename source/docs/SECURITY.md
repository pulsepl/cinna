# Security and privacy

Last reviewed 9 December 2026. To report a vulnerability, contact the founder directly. A public security contact arrives with the domain.

## Controls in place

**Accounts (Supabase Auth)**
- Passwords are stored by Supabase Auth (bcrypt), never by Cinna. The minimum is 10 characters, enforced by the server and checked in the browser.
- Email must be confirmed before first sign-in. Links work once and expire (sign-up 24 h, reset 1 h).
- No account enumeration: sign-up with a used email, password reset for an unknown email, and a wrong password versus an unknown email all look the same.
- A password reset, or a password change in Settings, signs out every other device. A "password changed" email is sent once custom SMTP is on.
- Secure email change: both the old and the new address must confirm.
- Optional two-step verification (TOTP) for everyone. **Required for Cinna HQ:** admin functions check for the role *and* a second-factor session (`aal2`) in the database, so a stolen password alone can't reach admin tools.
- Sessions: refresh-token rotation, a list of devices, and sign out of other devices or everywhere (revokes refresh tokens).
- Supabase Auth's built-in IP rate limits on sign-in, sign-up, verification and email sending.

**Data (Postgres)**
- The apps have no table privileges at all. Every action goes through a reviewed function that reads the caller from the verified token (`auth.uid()`). An id passed by the client is never trusted.
- RLS on every table, with owner-only policies as a second line of defence.
- `security definer` functions pin `search_path = ''`, and `EXECUTE` is revoked from `PUBLIC` (the common Supabase mistake that lets anyone call internal functions).
- An automated allow-list test fails if any table or function becomes reachable by `anon` or `authenticated` without being on the list. Verified on production after migration.
- Private data (date of birth, consent history) sits in separate tables that no public function returns.
- **Minors (under 18):** profiles start private and can't be public, are never returned to other people, and scouting stays off.
- The audit log records admin views, admin actions, username changes and account deletions. Its rows outlive deleted accounts. Admins see masked emails and never see dates of birth.
- Account deletion cascades through every table. The person's photos are deleted from storage first.

**Media**
- A private bucket. People write only in their own folder, with types and size limited by the bucket (JPEG/PNG/WebP, 5 MB).
- Photos are re-drawn in the browser before upload. That strips EXIF metadata, including GPS location.
- Viewers get one-hour signed links, and only for the current avatar or cover of a profile they're allowed to see.

**Web app**
- A strict Content-Security-Policy (meta tag) allows scripts only from the site itself and network calls only to the Cinna Supabase project. It's generated at build time.
- No `dangerouslySetInnerHTML`; React escapes all output. `robots: noindex` on the app, so private pages and profiles aren't indexed.
- Secrets: none in the repo. The publishable key is public by design. Supabase secret keys stay in the dashboard and are never placed in client code.

## Threat model (Sprint 1 scope) and how each case was tested

| Threat | Mitigation | Test |
|---|---|---|
| Reading another person's private data | No table access; `get_profile` returns only allowed fields | `test_cross_account_attacks_are_refused`, `test_register…` |
| Editing someone else's profile (IDOR) | Functions use `auth.uid()` and refuse unknown fields | PATCH /profiles and `id` smuggling refused |
| Privilege escalation to admin | `user_roles` not writable by apps; admin needs role + `aal2` | INSERT into user_roles refused; admin without MFA refused |
| Forged or altered tokens | Signature verified by the gateway / PostgREST | Forged signature → 401 |
| Calling internal helpers | `EXECUTE` revoked | `write_audit`, `has_platform_role` → 403 |
| Account enumeration | Uniform responses | `test_no_account_enumeration` |
| Brute force | Supabase Auth rate limits; MFA option | Relies on Supabase (not load-tested) |
| Injection | Parameterised functions; no dynamic SQL from input | Reviewed |
| XSS | React escaping, CSP | Reviewed. No script injection points found. |
| Malicious uploads | Re-encoded in browser; bucket type and size limits; owner folder only | Policies verified on production; upload to be exercised with the founder's account |
| Minors exposed publicly | Visibility forced private; `get_profile` hides | `test_age_rules_and_minor_protections` |
| Lost or stolen session | Sign out everywhere; reset revokes other devices | `test_sessions_list_and_sign_out_everywhere`, e2e reset |

## Known gaps (to close before a public launch)

1. **Email delivery** uses Supabase's test sender (team members only, 2 per hour). Set up custom SMTP with SPF/DKIM on Cinna's domain.
2. **Session storage on the web is `localStorage`** (standard for static single-page apps). An XSS bug could read a token, and the CSP is the mitigation. Moving `/app` to a server (Next.js) would allow httpOnly cookies. Recommended before handling payments.
3. **No CAPTCHA** on sign-up and reset. Add Cloudflare Turnstile or hCaptcha (Supabase supports both; needs a site key) before marketing pushes.
4. **"Require current password when updating"** and **leaked-password protection** are off. The app checks the current password itself; leaked-password checks need Supabase Pro.
5. **Security headers** on GitHub Pages can't be set beyond the meta CSP: no `frame-ancestors` or HSTS preload. Fixed when the site moves to a host with headers (or Cloudflare in front of the domain).
6. **No staging project** yet; tests run on the local stack. Create staging before Sprint 3.
7. **Backups:** the free plan has no automated backups. Supabase Pro includes daily backups. Until then, keep schema in git (done) and export data before risky changes.
8. Unconfirmed sign-ups keep their username reserved. Add a scheduled cleanup of accounts unconfirmed after 7 days (Sprint 2, `pg_cron`).
