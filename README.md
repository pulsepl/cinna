# Cinna

The world plays together. The social network for sport: find a game, meet the people who play, build a sporting identity.

- **Website and web app:** https://pulsepl.github.io/cinna (accounts at `/app`)
- **Backend:** Supabase project `cinna` (Canada Central)
- **iPhone app:** SwiftUI, TestFlight beta

This repository serves the built website from its root (GitHub Pages). Everything you edit is in `source/`:

| Folder | What |
|---|---|
| `source/build.py`, `source/assets/` | Marketing site. `python3 source/build.py` builds the site and the web app. |
| `source/app/` | Web app (Vite + React + TypeScript) |
| `source/supabase/` | Database migrations, auth email templates, API and security tests |
| `source/local/` | Private copy of the backend for development and tests |
| `source/docs/` | Mission, architecture, schema, API, tracker, security, deployment, testing, changelog, legal |

Start with [`source/docs/IMPLEMENTATION_TRACKER.md`](source/docs/IMPLEMENTATION_TRACKER.md).
