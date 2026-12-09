import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { EmailOtpType } from '@supabase/supabase-js';
import { sb } from '../../lib/supabase';
import { api } from '../../lib/api';
import { config, siteBase, siteLink } from '../../lib/config';
import { friendly } from '../../lib/errors';
import { takeLinkProblem, useSession } from '../../lib/session';
import { dobProblem, emailOk, nameProblem, passwordProblem, usernameProblem } from '../../lib/validation';
import { Button, Notice, PasswordInput, Spinner, TextInput, Wordmark } from '../../ui/kit';

/** Hash routes keep their own query string: #/auth/confirm?token_hash=…&type=… */
function useHashQuery() {
  const loc = useLocation();
  return new URLSearchParams(loc.search);
}

const redirectBase = () => `${siteBase()}/app/`;

export function AuthFrame({ title, sub, children, foot }: { title: string; sub?: ReactNode; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-card">
        <a href={siteLink('index.html')} aria-label="Cinna website"><Wordmark height={20} /></a>
        <h1>{title}</h1>
        {sub ? <p className="muted">{sub}</p> : null}
        {children}
      </div>
      {foot ? <p className="auth-foot">{foot}</p> : null}
    </div>
  );
}

function AccountTypeTabs({ active }: { active: 'athlete' | 'business' }) {
  return (
    <div className="seg" role="tablist" aria-label="Account type">
      <Link role="tab" aria-selected={active === 'athlete'} className={active === 'athlete' ? 'on' : ''} to="/signup">Athlete</Link>
      <Link role="tab" aria-selected={active === 'business'} className={active === 'business' ? 'on' : ''} to="/signup?type=business">Business</Link>
    </div>
  );
}

// ------------------------------------------------------------------------------------------ Sign up
export function SignUp() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [f, setF] = useState({ first: '', last: '', email: '', username: '', dob: '', password: '', terms: false, marketing: false });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [userState, setUserState] = useState<'idle' | 'checking' | 'free' | 'taken'>('idle');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checkSeq = useRef(0);
  const set = (k: keyof typeof f, v: string | boolean) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    const u = f.username;
    if (usernameProblem(u)) { setUserState('idle'); return; }
    const seq = ++checkSeq.current;
    setUserState('checking');
    const t = setTimeout(async () => {
      try {
        const free = await api.usernameAvailable(u);
        if (seq === checkSeq.current) setUserState(free ? 'free' : 'taken');
      } catch { if (seq === checkSeq.current) setUserState('idle'); }
    }, 350);
    return () => clearTimeout(t);
  }, [f.username]);

  if (params.get('type') === 'business') {
    return (
      <AuthFrame title="Business accounts" sub="For venues, clubs, leagues, academies and motorsport facilities." foot={<>Already have an athlete account? <Link to="/signin">Sign in</Link></>}>
        <AccountTypeTabs active="business" />
        <Notice>Business workspaces open in the next stage of the platform (Sprint 4): organization profiles, venue claims with verification, staff permissions and official events. Your business account will use the same Cinna sign-in you create today.</Notice>
        <div className="stack-sm" style={{ marginTop: 18 }}>
          <a className="btn primary" href={siteLink('business.html#join')}><span>Tell us about your venue</span></a>
          <Link className="btn ghost" to="/signup"><span>Create a personal account first</span></Link>
        </div>
      </AuthFrame>
    );
  }

  const errs = {
    first: nameProblem(f.first), last: nameProblem(f.last), email: emailOk(f.email) ? null : 'Enter a valid email address.',
    username: usernameProblem(f.username) ?? (userState === 'taken' ? 'That username is taken.' : null),
    dob: dobProblem(f.dob, config.minAge), password: passwordProblem(f.password, f.email), terms: f.terms ? null : 'Required to create an account.',
  };
  const show = (k: keyof typeof errs) => (touched[k] ? errs[k] : null);
  const maxDob = new Date(new Date().setFullYear(new Date().getFullYear() - config.minAge)).toISOString().slice(0, 10);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched({ first: true, last: true, email: true, username: true, dob: true, password: true, terms: true });
    if (Object.values(errs).some(Boolean) || userState === 'checking') return;
    setBusy(true); setError(null);
    const email = f.email.trim().toLowerCase();
    const { error: err } = await sb().auth.signUp({
      email, password: f.password,
      options: {
        emailRedirectTo: redirectBase(),
        data: { first_name: f.first.trim(), last_name: f.last.trim(), username: f.username, date_of_birth: f.dob,
                terms_version: config.termsVersion, privacy_version: config.privacyVersion, marketing_email: f.marketing, signup_source: 'web' },
      },
    });
    setBusy(false);
    if (err) { setError(friendly(err)); return; }
    navigate(`/check-email?email=${encodeURIComponent(email)}`);
  }

  return (
    <AuthFrame title="Create your account" sub="One Cinna account for the website and the iPhone app." foot={<>Already have an account? <Link to="/signin">Sign in</Link></>}>
      <AccountTypeTabs active="athlete" />
      <form onSubmit={submit} noValidate className="form" onBlur={(e) => { const n = (e.target as unknown as HTMLInputElement).name; if (n) setTouched((t) => ({ ...t, [n]: true })); }}>
        <div className="row2">
          <TextInput label="First name" name="first" autoComplete="given-name" value={f.first} onChange={(e) => set('first', e.target.value)} error={show('first')} maxLength={50} />
          <TextInput label="Last name" name="last" autoComplete="family-name" value={f.last} onChange={(e) => set('last', e.target.value)} error={show('last')} maxLength={50} />
        </div>
        <TextInput label="Email" name="email" type="email" autoComplete="email" inputMode="email" value={f.email} onChange={(e) => set('email', e.target.value)} error={show('email')} />
        <TextInput label="Username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={24}
          value={f.username} onChange={(e) => set('username', e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
          error={show('username')}
          hint={userState === 'checking' ? 'Checking…' : userState === 'free' ? <span className="ok">✓ @{f.username} is available</span> : 'Your public handle, like @avery_runs.'} />
        <TextInput label="Date of birth" name="dob" type="date" max={maxDob} min="1900-01-01" value={f.dob} onChange={(e) => set('dob', e.target.value)} error={show('dob')}
          hint={`Kept private. Cinna is for people ${config.minAge} and over.`} />
        <PasswordInput label="Password" name="password" autoComplete="new-password" value={f.password} onChange={(e) => set('password', e.target.value)} error={show('password')}
          hint="At least 10 characters. A short phrase works well." />
        <label className="check">
          <input type="checkbox" name="terms" checked={f.terms} onChange={(e) => set('terms', e.target.checked)} />
          <span>I agree to the <a href={siteLink('terms.html')} target="_blank" rel="noopener">Terms</a>, <a href={siteLink('privacy.html')} target="_blank" rel="noopener">Privacy policy</a> and <a href={siteLink('guidelines.html')} target="_blank" rel="noopener">Community guidelines</a>.</span>
        </label>
        {show('terms') ? <span className="field-error" role="alert">{errs.terms}</span> : null}
        <label className="check">
          <input type="checkbox" checked={f.marketing} onChange={(e) => set('marketing', e.target.checked)} />
          <span>Email me Cinna news and launch updates (optional).</span>
        </label>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" busy={busy}>Create account</Button>
      </form>
    </AuthFrame>
  );
}

// ------------------------------------------------------------------------------------- Check email
export function CheckEmail() {
  const q = useHashQuery();
  const email = q.get('email') ?? '';
  const [cooldown, setCooldown] = useState(0);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  useEffect(() => { if (!cooldown) return; const t = setTimeout(() => setCooldown(cooldown - 1), 1000); return () => clearTimeout(t); }, [cooldown]);
  async function resend() {
    const { error } = await sb().auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectBase() } });
    setMsg(error ? { tone: 'error', text: friendly(error) } : { tone: 'ok', text: 'Sent. Check your inbox and spam folder.' });
    setCooldown(60);
  }
  return (
    <AuthFrame title="Check your email" sub={<>We sent a confirmation link to <b>{email || 'your inbox'}</b>. Open it on this device or any other to finish creating your account.</>}
      foot={<>Wrong email? <Link to="/signup">Start again</Link> · <Link to="/signin">Sign in</Link></>}>
      <ul className="tips">
        <li>The link expires in 24 hours.</li>
        <li>Not there after a minute? Check spam or promotions.</li>
      </ul>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      {email ? <Button variant="ghost" onClick={resend} disabled={cooldown > 0}>{cooldown ? `Resend in ${cooldown}s` : 'Resend the email'}</Button> : null}
    </AuthFrame>
  );
}

// ------------------------------------------------------------------- Email link (token_hash) handler
export function ConfirmLink() {
  const q = useHashQuery();
  const navigate = useNavigate();
  const { session } = useSession();
  const [state, setState] = useState<'working' | 'failed' | 'email_change_half'>('working');
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const token_hash = q.get('token_hash');
    const type = (q.get('type') ?? 'email') as EmailOtpType;
    if (!token_hash) { setState('failed'); return; }
    sb().auth.verifyOtp({ token_hash, type }).then(({ data, error }) => {
      if (error) { setState('failed'); return; }
      if (type === 'email_change' && !data.session) { setState('email_change_half'); return; }
      navigate(type === 'email_change' ? '/settings/account?email=changed' : '/', { replace: true });
    });
  }, [q, navigate]);
  if (state === 'working') return <AuthFrame title="Confirming…"><Spinner label="Checking your link" /></AuthFrame>;
  if (state === 'email_change_half') {
    return <AuthFrame title="One more step" sub="That address is confirmed. Open the link we sent to your other email address to finish the change." foot={<Link to="/">Back to Cinna</Link>}><span /></AuthFrame>;
  }
  return (
    <AuthFrame title="This link didn’t work" sub="It may have expired, or it was already used. If you already confirmed your email, just sign in."
      foot={<Link to="/signup">Create an account</Link>}>
      <div className="stack-sm">
        {session ? <Button onClick={() => navigate('/')}>Continue to Cinna</Button> : <Button onClick={() => navigate('/signin')}>Sign in</Button>}
      </div>
    </AuthFrame>
  );
}

// ------------------------------------------------------------------------------------------- Sign in
export function SignIn() {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const [linkNote] = useState(() => takeLinkProblem());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!emailOk(email) || !password) { setError('Enter your email and password.'); return; }
    setBusy(true); setError(null); setUnconfirmed(false);
    const { error: err } = await sb().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setBusy(false);
    if (err) {
      setError(friendly(err));
      setUnconfirmed((err as { code?: string }).code === 'email_not_confirmed');
      return;
    }
    navigate('/', { replace: true });
  }
  async function resend() {
    const { error: err } = await sb().auth.resend({ type: 'signup', email: email.trim().toLowerCase(), options: { emailRedirectTo: redirectBase() } });
    if (err) setError(friendly(err)); else setSent(true);
  }

  return (
    <AuthFrame title="Sign in" sub="Welcome back. Use the same account as the Cinna app." foot={<>New to Cinna? <Link to="/signup">Create an account</Link></>}>
      {query.get('deleted') ? <Notice tone="ok">Your account and everything attached to it have been deleted.</Notice> : null}
      {linkNote === 'confirmed_elsewhere' ? <Notice tone="ok">Your email is confirmed. Sign in to continue.</Notice> : null}
      {linkNote === 'expired' ? <Notice tone="warn">That link has expired or was already used. If you already confirmed your email, just sign in. Otherwise sign in and we’ll offer to send a new link.</Notice> : null}
      {linkNote === 'recovery_elsewhere' ? <Notice tone="warn">Password reset links work in the browser where you asked for them. Open it there, or <Link to="/forgot">request a new link</Link> on this device.</Notice> : null}
      <form onSubmit={submit} className="form" noValidate>
        <TextInput label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordInput label="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="row-end"><Link to="/forgot" className="small">Forgot password?</Link></div>
        {error ? <Notice tone="error">{error}{unconfirmed && !sent ? <> <button type="button" className="link" onClick={resend}>Send the link again</button></> : null}{sent ? ' Sent. Check your inbox.' : null}</Notice> : null}
        <Button type="submit" busy={busy}>Sign in</Button>
      </form>
      <p className="small muted center" style={{ marginTop: 16 }}>Business workspaces open soon. <Link to="/signup?type=business">Learn more</Link></p>
    </AuthFrame>
  );
}

// ------------------------------------------------------------------------- Second factor at sign-in
export function MfaChallenge({ onDone }: { onDone: () => void }) {
  const { signOut } = useSession();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { data: factors, error: lErr } = await sb().auth.mfa.listFactors();
    const factor = factors?.totp.find((x) => x.status === 'verified');
    if (lErr || !factor) { setBusy(false); setError('No authenticator app is set up on this account.'); return; }
    const { error: vErr } = await sb().auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.replace(/\s/g, '') });
    setBusy(false);
    if (vErr) { setError(friendly({ code: 'mfa_verification_failed' })); return; }
    onDone();
  }
  return (
    <AuthFrame title="Two-step verification" sub="Enter the 6-digit code from your authenticator app." foot={<button className="link" onClick={() => signOut('local')}>Use a different account</button>}>
      <form onSubmit={submit} className="form">
        <TextInput label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" busy={busy}>Verify</Button>
      </form>
    </AuthFrame>
  );
}

// ----------------------------------------------------------------------------------- Forgot password
export function Forgot() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!emailOk(email)) { setError('Enter a valid email address.'); return; }
    setBusy(true); setError(null);
    const { error: err } = await sb().auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${redirectBase()}?flow=recovery` });
    setBusy(false);
    if (err && (err as { code?: string }).code?.startsWith('over_')) { setError(friendly(err)); return; }
    setDone(true);   // same answer whether or not the account exists
  }
  if (done) {
    return <AuthFrame title="Check your email" sub={<>If an account uses <b>{email}</b>, we’ve sent a link to choose a new password. It expires in 1 hour.</>} foot={<Link to="/signin">Back to sign in</Link>}><span /></AuthFrame>;
  }
  return (
    <AuthFrame title="Reset your password" sub="Enter your account’s email and we’ll send you a link." foot={<Link to="/signin">Back to sign in</Link>}>
      <form onSubmit={submit} className="form" noValidate>
        <TextInput label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" busy={busy}>Send reset link</Button>
      </form>
    </AuthFrame>
  );
}

// ------------------------------------------------------------------------------- Choose new password
export function ResetPassword() {
  const q = useHashQuery();
  const navigate = useNavigate();
  const { session } = useSession();
  const [phase, setPhase] = useState<'verifying' | 'form' | 'failed' | 'done'>(q.get('token_hash') ? 'verifying' : 'form');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ran = useRef(false);
  useEffect(() => {
    const token_hash = q.get('token_hash');
    if (!token_hash || ran.current) return;
    ran.current = true;
    sb().auth.verifyOtp({ token_hash, type: 'recovery' }).then(({ error: err }) => setPhase(err ? 'failed' : 'form'));
  }, [q]);

  if (phase === 'verifying') return <AuthFrame title="Checking your link…"><Spinner /></AuthFrame>;
  if (phase === 'failed' || (phase === 'form' && !session)) {
    return <AuthFrame title="This link didn’t work" sub="Reset links expire after an hour and work once. Request a new one." foot={<Link to="/signin">Back to sign in</Link>}><Button onClick={() => navigate('/forgot')}>Send a new link</Button></AuthFrame>;
  }
  if (phase === 'done') {
    return <AuthFrame title="Password updated" sub="You’re signed in with your new password, and every other device has been signed out. We’ve emailed you a note about the change."><Button onClick={() => navigate('/', { replace: true })}>Continue to Cinna</Button></AuthFrame>;
  }
  const problem = passwordProblem(pw, session?.user.email ?? '');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (problem) { setError(problem); return; }
    if (pw !== pw2) { setError('The passwords don’t match.'); return; }
    setBusy(true); setError(null);
    const { error: err } = await sb().auth.updateUser({ password: pw });
    if (err) { setBusy(false); setError(friendly(err)); return; }
    await sb().auth.signOut({ scope: 'others' });   // anyone signed in with the old password is signed out
    setBusy(false);
    setPhase('done');
  }
  return (
    <AuthFrame title="Choose a new password" sub={session?.user.email ? <>For <b>{session.user.email}</b></> : undefined}>
      <form onSubmit={submit} className="form" noValidate>
        <PasswordInput label="New password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} hint="At least 10 characters." />
        <PasswordInput label="Confirm new password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" busy={busy}>Save password</Button>
      </form>
    </AuthFrame>
  );
}

export function AccountsClosed() {
  return (
    <AuthFrame title="Web accounts are opening" sub="Cinna accounts on the web are being switched on. In the meantime, join the iPhone beta.">
      <a className="btn primary" href={config.betaUrl}><span>Join the iPhone beta</span></a>
    </AuthFrame>
  );
}
