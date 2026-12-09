# Deployment

## What runs where

| Piece | Where | How it's deployed |
|---|---|---|
| Website + web app | GitHub Pages, repo `pulsepl/cinna` (`main`, repo root) → https://pulsepl.github.io/cinna | `python3 source/build.py`, copy `source/site/` to the repo root, commit, push. Pages publishes in about a minute. |
| Database, Auth, Storage | Supabase project `cinna` (`zqgklsmypsbnketzvukg`, Canada Central, Free plan), organization "Cinna" | SQL migrations, applied in order (below) |
| iPhone app | TestFlight, from the founder's Mac (`Ship to TestFlight.command`) | Unchanged in Sprint 1 |

## Environment variables

The web app has **no secret configuration.** `source/cinna.config.json` holds the public values used at build time, and `.env.example` documents them. Never add a Supabase *secret* key (`sb_secret_…`) or the database password to the repo, the app, or a chat.

| Name | Used by | Value |
|---|---|---|
| `VITE_SUPABASE_URL` | web app build | `https://zqgklsmypsbnketzvukg.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | web app build | the project's **publishable** key (`sb_publishable_…`) |
| `VITE_SITE_URL` | web app build | `https://pulsepl.github.io/cinna` (change when the domain is live) |
| `VITE_ENV_NAME` | web app build | `production` (anything else shows a coloured environment badge) |

Server-side secrets that will exist later (Edge Functions, Sprint 2+): `SUPABASE_SERVICE_ROLE_KEY`/secret key, `RESEND_API_KEY`, `APNS_KEY`, `STRIPE_SECRET_KEY` (test mode). These live only in Supabase's Edge Function secrets.

## Applying migrations

1. Run the local suites first: `source/local/stack.sh start`, then `python3 source/supabase/tests/test_api.py` and the two browser suites (TESTING.md).
2. Commit and push the migration.
3. In the Supabase dashboard, open the SQL editor and paste the file. If you load it programmatically, check its SHA-256 against the committed file before running. Run the files one at a time, in filename order. The editor warns about "destructive operations" when a migration *defines* functions that delete; read the file before confirming.
4. Run the production check from TESTING.md ("Production checks"): no tables without RLS, no table grants to `anon`/`authenticated`, the exact anon function list.
5. Record the date in CHANGELOG.md.

**Rollback:** migrations are forward-only. To undo, write a new migration that reverses the change. Before any change that drops or rewrites data, take a backup first (Database → Backups on Pro; on Free, export with `pg_dump` through the connection string).

## Auth settings (production, set 9 Dec 2026)

- Site URL `https://pulsepl.github.io/cinna`. Redirect URLs: `https://pulsepl.github.io/cinna/**`.
- Email provider on, **Confirm email on**, secure email change on, minimum password length 10, anonymous sign-ins off.
- MFA: TOTP enabled (SMS needs Pro).
- **Email templates:** locked to Supabase's defaults until custom SMTP exists. The app handles both the default links (`?code=`) and Cinna's templates (`token_hash`). Both are tested.

## Founder steps (only you can do these)

### 1. Cinna's own email sender (unblocks sign-ups for everyone but you)
Supabase's built-in sender only delivers to members of the Supabase team (today, stefondgk@gmail.com), and only 2 emails an hour. Everyone else gets "Email delivery isn't switched on for this address yet."

**Recommended: a domain + Resend (free up to 3,000 emails a month, 100 a day)**
1. Buy the domain (e.g. at Cloudflare or Namecheap).
2. Create a Resend account, add the domain and copy the DNS records it shows (SPF, DKIM) into the domain's DNS. Then create an API key.
3. In Supabase → Authentication → Emails → SMTP settings, turn on custom SMTP: host `smtp.resend.com`, port `465`, username `resend`, password = the Resend API key, sender `accounts@<domain>`, name `Cinna`. **You type the key there yourself.**
4. Tell Claude. It then pastes `source/supabase/templates/*.html` into the templates (subjects are in `build_templates.py`), switches on the password-changed and email-changed notices, raises the email rate limit, and runs the email tests with two real inboxes.

**Stopgap without a domain:** a Gmail address for Cinna with 2-step verification and an *app password*, used as SMTP (`smtp.gmail.com`, port 465). It works for a small beta, but mail comes from a gmail.com address and Gmail caps daily sends.

### 2. Make an admin (after you've signed up)
Run in the SQL editor, with your own email:
```sql
insert into public.user_roles (user_id, role)
select id, 'platform_admin' from auth.users where email = 'stefondgk@gmail.com'
on conflict do nothing;
```
Then on the website: **Settings → Security → Set up two-step verification**. Cinna HQ appears in the sidebar and opens after the code check.

### 3. Before inviting real users at scale
- **Supabase Pro ($25 USD/month):** free projects pause after a week without activity, and the free plan has no automated backups. Pro removes the pausing and adds daily backups.
- A **staging project** (second free project) for running tests against hosted Supabase.
- **CAPTCHA** (Cloudflare Turnstile site key) for sign-up and reset.

### 4. Later
- **Sign in with Apple:** a Services ID + Sign in with Apple key from the Apple Developer account.
- **Google sign-in:** an OAuth client in Google Cloud.
- **Push notifications:** an APNs key.
- **Domain for the website:** point it at GitHub Pages (CNAME), then update the Site URL, the redirect URLs and `cinna.config.json`.

## Monitoring

- Supabase dashboard: Auth logs, Postgres logs, API Gateway logs, Advisors (security and performance lints). Check Advisors after each migration.
- Cinna HQ shows account totals, sign-ups, onboarding and the audit log.
- Not yet: error monitoring for the web app (e.g. Sentry) and uptime alerts. Planned with Sprint 2.
