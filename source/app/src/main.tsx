import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import './styles.css';
import { accountsOpen, config, siteLink } from './lib/config';
import { SessionProvider, useSession } from './lib/session';
import { sb } from './lib/supabase';
import { AccountsClosed, CheckEmail, ConfirmLink, Forgot, MfaChallenge, ResetPassword, SignIn, SignUp } from './pages/auth/AuthPages';
import { Admin } from './pages/Admin';
import { Home } from './pages/Home';
import { Onboarding } from './pages/Onboarding';
import { EditProfile, MyProfile, PublicProfilePage } from './pages/Profile';
import { Settings } from './pages/Settings';
import { NotFound, Soon } from './pages/Soon';
import { Shell, SECTIONS } from './ui/Shell';
import { Spinner, Wordmark } from './ui/kit';

function useMfaGate() {
  const { session } = useSession();
  const [need, setNeed] = useState<boolean | null>(null);
  useEffect(() => {
    if (!session) { setNeed(null); return; }
    sb().auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => setNeed(!!data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'));
  }, [session]);
  return [need, () => setNeed(false)] as const;
}

/** Signed-in, verified (second factor if enrolled) and onboarded. */
function RequireAccount({ children, allowUnboarded = false }: { children: ReactNode; allowUnboarded?: boolean }) {
  const { ready, session, account, accountError, recovery } = useSession();
  const [needMfa, clearMfa] = useMfaGate();
  const loc = useLocation();
  if (!ready || (session && needMfa === null)) return <Spinner />;
  if (!session) return <Navigate to={`/signin?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (recovery) return <Navigate to="/auth/reset" replace />;
  if (needMfa) return <MfaChallenge onDone={clearMfa} />;
  if (!account) return accountError && accountError !== 'account_not_found' ? <div className="page narrow"><p className="muted">We couldn’t load your account. Refresh to try again.</p></div> : <Spinner />;
  if (!account.onboarded_at && !allowUnboarded) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { ready, session } = useSession();
  if (!ready) return <Spinner />;
  return session ? <Navigate to="/" replace /> : <>{children}</>;
}

function Root() {
  const { ready, session, account, recovery } = useSession();
  if (!ready) return <Spinner />;
  if (!session) return <Navigate to="/signin" replace />;
  if (recovery) return <Navigate to="/auth/reset" replace />;
  if (!account) return <RequireAccount allowUnboarded><Spinner /></RequireAccount>;
  return <Navigate to={account.onboarded_at ? '/home' : '/onboarding'} replace />;
}

function PublicFrame({ children }: { children: ReactNode }) {
  const { session } = useSession();
  return (
    <div className="public-frame">
      <header className="public-top"><a href={siteLink('index.html')}><Wordmark /></a>
        <nav>{session ? <a className="btn ghost" href="#/"><span>Back to Cinna</span></a> : <><a className="btn quiet" href="#/signin"><span>Sign in</span></a><a className="btn primary" href="#/signup"><span>Join Cinna</span></a></>}</nav>
      </header>
      {children}
    </div>
  );
}

function App() {
  if (!accountsOpen) return <AccountsClosed />;
  return (
    <SessionProvider>
      {config.envName !== 'production' ? <div className="env-flag">{config.envName} environment</div> : null}
      <Routes>
        <Route path="/" element={<Root />} />
        <Route path="/signin" element={<GuestOnly><SignIn /></GuestOnly>} />
        <Route path="/signup" element={<GuestOnly><SignUp /></GuestOnly>} />
        <Route path="/check-email" element={<CheckEmail />} />
        <Route path="/forgot" element={<GuestOnly><Forgot /></GuestOnly>} />
        <Route path="/auth/confirm" element={<ConfirmLink />} />
        <Route path="/auth/reset" element={<ResetPassword />} />
        <Route path="/onboarding" element={<RequireAccount allowUnboarded><Onboarding /></RequireAccount>} />
        <Route path="/u/:username" element={<PublicFrameRoute />} />
        <Route element={<RequireAccount><Shell /></RequireAccount>}>
          <Route path="/home" element={<Home />} />
          <Route path="/profile" element={<MyProfile />} />
          <Route path="/profile/edit" element={<EditProfile />} />
          <Route path="/settings" element={<Navigate to="/settings/account" replace />} />
          <Route path="/settings/:tab" element={<Settings />} />
          <Route path="/admin" element={<Admin />} />
          {SECTIONS.filter((s) => !s.live).map((s) => <Route key={s.to} path={s.to} element={<Soon />} />)}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </SessionProvider>
  );
}

function PublicFrameRoute() {
  const { session, account } = useSession();
  if (session && account?.onboarded_at) {
    return <Routes><Route element={<Shell />}><Route path="*" element={<PublicProfilePage />} /></Route></Routes>;
  }
  return <PublicFrame><PublicProfilePage /></PublicFrame>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><HashRouter><App /></HashRouter></StrictMode>);
