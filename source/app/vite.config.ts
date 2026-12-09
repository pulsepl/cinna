import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// The app is served from <site>/app/ on GitHub Pages, so every URL it builds is relative.
// The Content-Security-Policy is written into index.html at build time, allowing only this
// project's Supabase origin, so injected scripts can't send data anywhere else.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const api = env.VITE_SUPABASE_URL ? new URL(env.VITE_SUPABASE_URL).origin : '';
  const ws = api.replace(/^http/, 'ws');
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    `img-src 'self' data: blob: https://images.unsplash.com ${api}`.trim(),
    `connect-src 'self' ${api} ${ws}`.trim(),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-src 'none'",
  ].join('; ');
  return {
    base: './',
    plugins: [react(), { name: 'cinna-csp', transformIndexHtml: (html) => html.replace('%CSP%', csp) }],
    build: { outDir: 'dist', emptyOutDir: true, sourcemap: false, chunkSizeWarningLimit: 700 },
  };
});
