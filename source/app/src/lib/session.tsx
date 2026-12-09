import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { sb } from './supabase';
import { api } from './api';
import type { Account } from './types';

interface SessionState {
  ready: boolean;                       // the first session check has finished
  session: Session | null;
  account: Account | null;
  accountError: string | null;
  recovery: boolean;                    // signed in through a password-reset link
  setAccount: (a: Account) => void;
  reload: () => Promise<Account | null>;
  /** Re-reads the account if the copy on screen is older than maxAgeMs (keeps devices in step). */
  refreshIfStale: (maxAgeMs?: number) => void;
  signOut: (scope?: 'local' | 'others' | 'global') => Promise<void>;
}

const Ctx = createContext<SessionState | null>(null);

// Email links that use Supabase's default templates land on /app/?code=… (or #error=… when the link
// is expired). Read what arrived before supabase-js or the router touch the address bar.
const arrival = (() => {
  const search = new URLSearchParams(window.location.search);
  const hash = window.location.hash.startsWith('#error') ? new URLSearchParams(window.location.hash.slice(1)) : null;
  if (hash) window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/signin');
  return {
    hadCode: search.has('code'),
    recovery: search.get('flow') === 'recovery',
    errorCode: hash?.get('error_code') ?? search.get('error_code'),
  };
})();
/** Why an email link didn't sign the person in, for the sign-in page to explain. */
export type LinkProblem = null | 'expired' | 'confirmed_elsewhere' | 'recovery_elsewhere';
let linkProblem: LinkProblem = arrival.errorCode ? 'expired' : null;
export const takeLinkProblem = (): LinkProblem => { const p = linkProblem; linkProblem = null; return p; };

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [account, setAccountState] = useState<Account | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState(() => arrival.recovery);
  const loadedFor = useRef<string | null>(null);
  const loadedAt = useRef(0);

  useEffect(() => {
    const client = sb();
    client.auth.getSession().then(({ data }) => {
      // A ?code= that couldn't be exchanged means the link was opened in a different browser from the
      // one that asked for it. Sign-up links still confirmed the email; reset links need the same browser.
      if (arrival.hadCode && !data.session && !linkProblem) linkProblem = arrival.recovery ? 'recovery_elsewhere' : 'confirmed_elsewhere';
      if (arrival.hadCode && !data.session) setRecovery(false);
      setSession(data.session); setReady(true);
    });
    // Never call other Supabase methods inside this callback (it can deadlock); just record state.
    const { data: sub } = client.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') { setAccountState(null); loadedFor.current = null; setRecovery(false); }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Tidy the address bar after an email link has been exchanged for a session.
  useEffect(() => {
    if (session && /[?&](code|flow)=/.test(window.location.search)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    }
  }, [session]);

  const reload = useCallback(async () => {
    try {
      const a = await api.me();
      loadedAt.current = Date.now();
      setAccountState(a); setAccountError(null);
      return a;
    } catch (e) {
      const code = (e as { message?: string }).message;
      setAccountError(code ?? 'error');
      if (code === 'account_not_found') { await sb().auth.signOut({ scope: 'local' }); }
      return null;
    }
  }, []);

  useEffect(() => {
    const uid = session?.user.id ?? null;
    if (!uid) { setAccountState(null); return; }
    if (loadedFor.current === uid) return;
    loadedFor.current = uid;
    void reload();
  }, [session?.user.id, reload]);

  const refreshIfStale = useCallback((maxAgeMs = 1000) => {
    if (loadedFor.current && Date.now() - loadedAt.current > maxAgeMs) void reload();
  }, [reload]);

  // Coming back to the tab (or the phone waking up) picks up changes made on another device.
  useEffect(() => {
    const wake = () => { if (document.visibilityState === 'visible') refreshIfStale(15000); };
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    return () => { window.removeEventListener('focus', wake); document.removeEventListener('visibilitychange', wake); };
  }, [refreshIfStale]);

  const signOut = useCallback(async (scope: 'local' | 'others' | 'global' = 'local') => {
    await sb().auth.signOut({ scope });
    if (scope !== 'others') { setAccountState(null); loadedFor.current = null; }
  }, []);

  const value = useMemo<SessionState>(() => ({
    ready, session, account, accountError, recovery,
    setAccount: (a) => { loadedAt.current = Date.now(); setAccountState(a); }, reload, refreshIfStale, signOut,
  }), [ready, session, account, accountError, recovery, reload, refreshIfStale, signOut]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}

export const displayName = (a: { display_name: string | null; first_name: string; last_name: string }) =>
  a.display_name || `${a.first_name} ${a.last_name}`;
