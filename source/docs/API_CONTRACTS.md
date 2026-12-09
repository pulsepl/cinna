# API contracts

Both clients (the website's `/app` and, from Sprint 5, the iPhone app) use exactly these calls. There is no separate web API, and both must go through these functions.

- **Base URL:** `https://zqgklsmypsbnketzvukg.supabase.co`
- **Key:** the publishable key in `source/cinna.config.json` (safe to ship; access is decided by the database).
- **Auth:** Supabase Auth at `/auth/v1/*`, through `supabase-js` (web) or `supabase-swift` (iOS).
- **Data:** `POST /rest/v1/rpc/<function>` with a JSON body of named parameters. Headers: `apikey: <publishable key>`, `Authorization: Bearer <access token>` (omit the bearer for public functions).

## Versioning

Functions are the contract. A breaking change ships as a new function (`get_my_account_v2`) while the old one keeps working until every released iOS build has moved over. Adding keys to a returned object is not a breaking change. The `/api/v1/...` namespaces in the Phase VII brief map onto groups of these functions, as the list below shows.

## Errors

PostgREST returns `{ "code", "message", "details", "hint" }`. Cinna's functions put a **stable machine code in `message`**, and clients map codes to copy (`app/src/lib/errors.ts`).

| HTTP | When | Example `message` |
|---|---|---|
| 400 | Invalid input | `username_invalid`, `profile_invalid`, `sport_unknown`, `position_invalid`, `preferences_invalid`, `unknown_field`, `confirmation_mismatch`, `not_eligible` |
| 401 | Not signed in / not allowed for anonymous callers | `permission denied for function …` |
| 403 | Signed in but not permitted | `not_authorized`, `mfa_required`, `account_not_active` |
| 404 | Account missing | `account_not_found` |
| 409 | Conflict | `username_unavailable`, `admin_account`, `cannot_change_own_status` |
| 429 | Too soon | `username_change_too_soon` (hint = date it's allowed again) |

## Authentication flows (`/auth/v1`, via the SDKs)

| Flow | Call | Notes |
|---|---|---|
| Sign up | `signUp({ email, password, options: { emailRedirectTo: <site>/app/, data: { first_name, last_name, username, date_of_birth, terms_version, privacy_version, marketing_email, signup_source: 'web' \| 'ios' } } })` | No session until the email is confirmed. Same response whether or not the email is already registered. Under-16 or missing consent: refused. |
| Confirm email | Custom template: `verifyOtp({ token_hash, type: 'email' })` at `#/auth/confirm`. Default template: Supabase redirects to `<site>/app/?code=…` and the SDK exchanges it. | Works on any device. A code opened in another browser still confirms the email; the person then signs in. |
| Sign in | `signInWithPassword({ email, password })`, then if `mfa.getAuthenticatorAssuranceLevel().nextLevel === 'aal2'`, `mfa.challengeAndVerify({ factorId, code })` | Wrong password and unknown email give the same error. |
| Forgot password | `resetPasswordForEmail(email, { redirectTo: <site>/app/?flow=recovery })` | Always "if an account exists, we sent a link". |
| Set new password | `verifyOtp({ token_hash, type: 'recovery' })` or the `?code=` exchange, then `updateUser({ password })`, then `signOut({ scope: 'others' })` | Reset links work once and expire in 1 hour. |
| Change email | `updateUser({ email }, { emailRedirectTo })` | Secure email change: both addresses must confirm. |
| Two-step verification | `mfa.enroll({ factorType: 'totp' })` → QR + secret, `mfa.challengeAndVerify`, `mfa.unenroll` | Required for Cinna HQ. |
| Sign out | `signOut({ scope: 'local' \| 'others' \| 'global' })` | `global` revokes every refresh token. |

## Data functions

### Public (anyone, signed in or not)
| Function | Input | Output |
|---|---|---|
| `list_sports` | — | `[{ id, name, category, positions[] }]` |
| `username_available` | `p_username` | `boolean` (false for taken, invalid or reserved) |
| `get_profile` | `p_username` | `null` if missing or not visible, else `{ id, username, first_name, last_name, display_name, bio, location_label (null if hidden), avatar_path, cover_path, sports[], member_since 'YYYY-MM', is_self, visibility (only for self) }` |

### Your account (signed in)
| Function | Input | Output |
|---|---|---|
| `get_my_account` | — | Account: profile fields, `email`, `status`, `onboarded_at`, `date_of_birth`, `is_minor`, `marketing_email`, `sports[]`, `preferences{availability[], play_styles[], travel_km, competitive_level, motorsport_interests[], recruitment_preference}`, `roles[]` |
| `update_my_profile` | `p`: any of `username, first_name, last_name, display_name, bio, location_label, show_location, visibility, avatar_path, cover_path` | Account |
| `set_my_sports` | `p_sports`: `[{ sport_id, skill_level, positions[], is_primary }]` (≤10) | Account |
| `update_my_preferences` | `p`: any of the preference keys | Account |
| `set_my_date_of_birth` | `p_date_of_birth` | Account (only if not already set) |
| `complete_onboarding` | — | Account (`onboarded_at` set) |
| `record_consent` | `p_kind, p_version, p_granted` | Account |
| `list_my_sessions` | — | `[{ id, created_at, last_active_at, user_agent, ip (shortened), aal, is_current }]` |
| `export_my_data` | — | Everything held about the caller |
| `delete_my_account` | `p_confirm` (the username) | 204. Clients delete the person's files from `profile-media` first. |
| `my_access` | — | `{ roles[], aal, is_admin }` |

### Cinna HQ (role `platform_admin` **and** a second-factor session; every call is audited)
| Function | Input | Output |
|---|---|---|
| `admin_overview` | — | Counts, 30-day sign-ups, top sports, recent accounts |
| `admin_list_accounts` | `p_search, p_limit (≤200), p_offset` | `{ total, items[{ id, username, name, email (masked), email_confirmed, created_at, last_sign_in_at, onboarded, status, is_minor, roles[] }] }` |
| `admin_set_account_status` | `p_user, p_status, p_reason (≥5 chars)` | `{ id, status }` |
| `admin_audit_log` | `p_limit (≤500)` | Recent entries with actor username |

### Storage
`profile-media` bucket. Uploads go to `<user id>/<kind>-<timestamp>.webp` with `upsert: false`. Reads use `createSignedUrl(path, 3600)`. Allowed when you own the file, or when it's the current avatar or cover of a profile you're allowed to see.

## Mapping to the brief's namespaces

| Brief | Today |
|---|---|
| `/api/v1/auth` | Supabase Auth (`/auth/v1`) |
| `/api/v1/me` | `get_my_account`, `update_my_profile`, `set_my_sports`, `update_my_preferences`, `complete_onboarding`, `record_consent`, `list_my_sessions`, `export_my_data`, `delete_my_account` |
| `/api/v1/profiles` | `get_profile`, `username_available` |
| `/api/v1/admin` | `admin_*`, `my_access` |
| connections, posts, messages, notifications | Sprint 2 |
| events, invitations, facilities, clubs | Sprint 3 |
| organizations | Sprint 4 |
| statistics | Sprint 6 |
| motorsport, vehicles | Sprint 7 |
| competitions, opportunities, bookings, integrations | Sprint 9 |

## iOS integration (Sprint 5)

- Add `supabase-swift` (Swift Package Manager). Create one `SupabaseClient` with the same URL and publishable key, and the default Keychain session storage.
- **Sign up:** send the same `data` keys with `signup_source: 'ios'`. Use the app's date-of-birth and consent screens, which match the web wording and versions.
- **Email links:** register `https://pulsepl.github.io/cinna/app/` (later the real domain) as a Universal Link, or keep links opening on the web. Both work because confirmation is device-independent.
- **Replace `AppStore` local mutations** with the functions above, one screen at a time: profile and settings first, then social (Sprint 2), then events (Sprint 3).
- Map errors through the same codes. Never decide permissions in Swift; display what the functions return.
- The demo snapshot (`site1sports-demo.json`) remains only behind a clearly labelled demo mode, and is removed before the App Store launch.
