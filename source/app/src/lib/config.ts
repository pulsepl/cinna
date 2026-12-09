// Public configuration only. The anon (publishable) key is designed to ship in browsers: what it can
// do is limited by the database's grants and row-level security, not by keeping it secret.
export const config = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL ?? '',
  supabaseKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
  envName: import.meta.env.VITE_ENV_NAME ?? 'production',
  betaUrl: 'https://testflight.apple.com/join/S8zFKzYh',
  termsVersion: '2026-12-beta',
  privacyVersion: '2026-12-beta',
  minAge: 16,
};

export const accountsOpen = Boolean(config.supabaseUrl && config.supabaseKey);

/** The public website's base URL, e.g. https://pulsepl.github.io/cinna (works on any host). */
export function siteBase(): string {
  const fromEnv = (import.meta.env.VITE_SITE_URL ?? '').replace(/\/$/, '');
  if (fromEnv) return fromEnv;
  return window.location.origin + window.location.pathname.replace(/\/app\/.*$|\/app$/, '');
}

/** Absolute link into the app, e.g. appLink('/u/avery') → https://…/app/#/u/avery */
export const appLink = (path: string) => `${siteBase()}/app/#${path.startsWith('/') ? path : '/' + path}`;
/** Link to a page of the public website, relative to the app. */
export const siteLink = (page: string) => `../${page}`;
