import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config, accountsOpen } from './config';

let client: SupabaseClient | null = null;

/** The one Supabase client for the app. PKCE flow; the session is kept in this browser's storage. */
export function sb(): SupabaseClient {
  if (!accountsOpen) throw new Error('Accounts are not configured for this build.');
  if (!client) {
    client = createClient(config.supabaseUrl, config.supabaseKey, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'cinna.auth' },
      global: { headers: { 'x-client-info': 'cinna-web/0.1' } },
    });
  }
  return client;
}
