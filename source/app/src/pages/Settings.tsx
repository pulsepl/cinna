import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { NavLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { Factor } from '@supabase/supabase-js';
import { api } from '../lib/api';
import { config, siteBase } from '../lib/config';
import { friendly } from '../lib/errors';
import { removeAllMedia } from '../lib/media';
import { useSession } from '../lib/session';
import { sb } from '../lib/supabase';
import type { SessionInfo, Visibility } from '../lib/types';
import { emailOk, passwordProblem, usernameProblem } from '../lib/validation';
import { Button, Card, Chip, Modal, Notice, PasswordInput, Spinner, TextInput, Toggle, fmtDate } from '../ui/kit';

const TABS = [['account', 'Account'], ['security', 'Security'], ['privacy', 'Privacy'], ['data', 'Your data']] as const;

export function Settings() {
  const { tab = 'account' } = useParams();
  return (
    <div className="page narrow">
      <header className="page-head"><h1>Settings</h1></header>
      <nav className="tabs" aria-label="Settings sections">{TABS.map(([id, name]) => <NavLink key={id} to={`/settings/${id}`} className={({ isActive }) => (isActive || (tab === id) ? 'on' : '')}>{name}</NavLink>)}</nav>
      {tab === 'account' ? <AccountTab /> : tab === 'security' ? <SecurityTab /> : tab === 'privacy' ? <PrivacyTab /> : <DataTab />}
    </div>
  );
}

type Msg = { tone: 'ok' | 'error' | 'info'; text: string } | null;

function AccountTab() {
  const { account, session, setAccount } = useSession();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [emailMsg, setEmailMsg] = useState<Msg>(params.get('email') === 'changed' ? { tone: 'ok', text: 'Your email address has been changed.' } : null);
  const [username, setUsername] = useState(account?.username ?? '');
  const [userMsg, setUserMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState<string | null>(null);
  if (!account) return null;
  const pendingEmail = session?.user.new_email;

  async function changeEmail(e: FormEvent) {
    e.preventDefault();
    if (!emailOk(email)) { setEmailMsg({ tone: 'error', text: 'Enter a valid email address.' }); return; }
    setBusy('email');
    const { error } = await sb().auth.updateUser({ email: email.trim().toLowerCase() }, { emailRedirectTo: `${siteBase()}/app/` });
    setBusy(null);
    setEmailMsg(error ? { tone: 'error', text: friendly(error) } : { tone: 'ok', text: `Almost done: open the links we sent to ${account?.email} and ${email}. The change happens when both are confirmed.` });
    if (!error) setEmail('');
  }
  async function changeUsername(e: FormEvent) {
    e.preventDefault();
    const p = usernameProblem(username);
    if (p) { setUserMsg({ tone: 'error', text: p }); return; }
    setBusy('user');
    try { setAccount(await api.updateProfile({ username })); setUserMsg({ tone: 'ok', text: 'Username updated. Your old profile link no longer works.' }); }
    catch (err) { setUserMsg({ tone: 'error', text: friendly(err) }); }
    finally { setBusy(null); }
  }

  return (
    <div className="stack">
      <Card title="Email">
        <p>{account.email}</p>
        {pendingEmail ? <Notice>Waiting for you to confirm the change to <b>{pendingEmail}</b>.</Notice> : null}
        <form onSubmit={changeEmail} className="form inline-form">
          <TextInput label="New email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" variant="ghost" busy={busy === 'email'}>Change email</Button>
        </form>
        {emailMsg ? <Notice tone={emailMsg.tone}>{emailMsg.text}</Notice> : null}
      </Card>
      <Card title="Username">
        <form onSubmit={changeUsername} className="form inline-form">
          <TextInput label="Username" value={username} maxLength={24} autoCapitalize="none" spellCheck={false}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} hint="You can change it once every 14 days." />
          <Button type="submit" variant="ghost" busy={busy === 'user'} disabled={username === account.username}>Save</Button>
        </form>
        {userMsg ? <Notice tone={userMsg.tone}>{userMsg.text}</Notice> : null}
      </Card>
      <Card title="Account">
        <dl className="facts">
          <div><dt>Name</dt><dd>{account.first_name} {account.last_name}</dd></div>
          <div><dt>Member since</dt><dd>{fmtDate(account.created_at)}</dd></div>
          <div><dt>Date of birth</dt><dd>{account.date_of_birth ? fmtDate(account.date_of_birth + 'T12:00:00') : 'Not set'} <span className="muted small">(private)</span></dd></div>
          <div><dt>Account type</dt><dd>Athlete{account.roles.length ? ' · ' + account.roles.map((r) => r.replace('platform_', 'Cinna ')).join(', ') : ''}</dd></div>
        </dl>
      </Card>
    </div>
  );
}

function describeAgent(ua: string | null) {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /Cinna|CFNetwork|Darwin/.test(ua) ? 'Cinna app' : 'Browser';
  const os = /iPhone|iPad/.test(ua) ? 'iPhone' : /Mac OS X/.test(ua) ? 'Mac' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}

function SecurityTab() {
  const { session, signOut } = useSession();
  const navigate = useNavigate();
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [pwMsg, setPwMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [aal, setAal] = useState<string | null>(null);
  const [enrol, setEnrol] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [mfaMsg, setMfaMsg] = useState<Msg>(null);
  const [sessions, setSessions] = useState<SessionInfo[] | null>(null);
  const email = session?.user.email ?? '';

  const loadMfa = useCallback(async () => {
    const [{ data: f }, { data: level }] = await Promise.all([sb().auth.mfa.listFactors(), sb().auth.mfa.getAuthenticatorAssuranceLevel()]);
    setFactors(f?.all ?? []); setAal(level?.currentLevel ?? null);
  }, []);
  const loadSessions = useCallback(() => api.sessions().then(setSessions).catch(() => setSessions([])), []);
  useEffect(() => { void loadMfa(); void loadSessions(); }, [loadMfa, loadSessions]);
  const verified = factors?.filter((f) => f.factor_type === 'totp' && f.status === 'verified') ?? [];

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    const p = passwordProblem(pw, email);
    if (p) { setPwMsg({ tone: 'error', text: p }); return; }
    setBusy('pw'); setPwMsg(null);
    const check = await sb().auth.signInWithPassword({ email, password: cur });
    if (check.error) { setBusy(null); setPwMsg({ tone: 'error', text: 'Your current password is incorrect.' }); return; }
    const { error } = await sb().auth.updateUser({ password: pw });
    if (error) { setBusy(null); setPwMsg({ tone: 'error', text: friendly(error) }); return; }
    await sb().auth.signOut({ scope: 'others' });
    setBusy(null);
    setCur(''); setPw(''); setPwMsg({ tone: 'ok', text: 'Password changed, and your other devices were signed out. We’ve emailed you a note about it.' });
    void loadSessions();
  }
  async function startEnrol() {
    setBusy('mfa'); setMfaMsg(null);
    for (const f of factors ?? []) if (f.status !== 'verified') await sb().auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await sb().auth.mfa.enroll({ factorType: 'totp', friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}` });
    setBusy(null);
    if (error || !data) { setMfaMsg({ tone: 'error', text: friendly(error) }); return; }
    setEnrol({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }
  async function confirmEnrol(e: FormEvent) {
    e.preventDefault();
    if (!enrol) return;
    setBusy('mfa');
    const { error } = await sb().auth.mfa.challengeAndVerify({ factorId: enrol.id, code: code.replace(/\s/g, '') });
    setBusy(null);
    if (error) { setMfaMsg({ tone: 'error', text: friendly({ code: 'mfa_verification_failed' }) }); return; }
    setEnrol(null); setCode(''); setMfaMsg({ tone: 'ok', text: 'Two-step verification is on. You’ll enter a code from your app when you sign in.' });
    await loadMfa(); void loadSessions();
  }
  async function removeFactor(id: string) {
    setBusy('mfa');
    const { error } = await sb().auth.mfa.unenroll({ factorId: id });
    setBusy(null);
    if (error) { setMfaMsg({ tone: 'error', text: aal !== 'aal2' ? 'Sign out and back in with your code first, then remove it.' : friendly(error) }); return; }
    setMfaMsg({ tone: 'info', text: 'Two-step verification is off.' });
    await loadMfa();
  }

  return (
    <div className="stack">
      <Card title="Password">
        <form onSubmit={changePassword} className="form">
          <PasswordInput label="Current password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} />
          <PasswordInput label="New password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} hint="At least 10 characters." />
          {pwMsg ? <Notice tone={pwMsg.tone}>{pwMsg.text}</Notice> : null}
          <div><Button type="submit" variant="ghost" busy={busy === 'pw'} disabled={!cur || !pw}>Change password</Button></div>
        </form>
      </Card>
      <Card title="Two-step verification">
        <p className="muted small">Adds a 6-digit code from an authenticator app (Apple Passwords, Google Authenticator, 1Password…) when you sign in. Required for Cinna staff.</p>
        {factors === null ? <Spinner /> : verified.length ? (
          <ul className="factor-list">{verified.map((f) => <li key={f.id}><span><b>Authenticator app</b> <span className="muted small">added {fmtDate(f.created_at)}</span></span><Button variant="quiet" onClick={() => removeFactor(f.id)} busy={busy === 'mfa'}>Turn off</Button></li>)}</ul>
        ) : enrol ? (
          <form onSubmit={confirmEnrol} className="form mfa-enrol">
            <img src={enrol.qr} alt="QR code to add Cinna to your authenticator app" width={180} height={180} />
            <p className="small">Scan with your authenticator app, or enter this key: <code className="secret">{enrol.secret}</code></p>
            <TextInput label="6-digit code from the app" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} />
            <div className="row-gap"><Button type="submit" busy={busy === 'mfa'}>Turn on</Button><Button type="button" variant="quiet" onClick={() => setEnrol(null)}>Cancel</Button></div>
          </form>
        ) : <Button variant="ghost" onClick={startEnrol} busy={busy === 'mfa'}>Set up two-step verification</Button>}
        {mfaMsg ? <Notice tone={mfaMsg.tone}>{mfaMsg.text}</Notice> : null}
      </Card>
      <Card title="Where you’re signed in">
        {sessions === null ? <Spinner /> : (
          <ul className="session-list">
            {sessions.map((s) => (
              <li key={s.id}>
                <div><b>{describeAgent(s.user_agent)}</b>{s.is_current ? <span className="pill quiet">This device</span> : null}
                  <p className="muted small">Last active {fmtDate(s.last_active_at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{s.ip ? ` · ${s.ip}` : ''}</p></div>
              </li>
            ))}
          </ul>
        )}
        <div className="row-gap">
          <Button variant="ghost" onClick={async () => { await signOut('others'); void loadSessions(); }}>Sign out other devices</Button>
          <Button variant="quiet" onClick={async () => { await signOut('global'); navigate('/signin'); }}>Sign out everywhere</Button>
        </div>
      </Card>
    </div>
  );
}

function PrivacyTab() {
  const { account, setAccount } = useSession();
  const [msg, setMsg] = useState<Msg>(null);
  if (!account) return null;
  const run = async (work: () => Promise<import('../lib/types').Account>, ok: string) => {
    setMsg(null);
    try { setAccount(await work()); setMsg({ tone: 'ok', text: ok }); } catch (e) { setMsg({ tone: 'error', text: friendly(e) }); }
  };
  const vis: { id: Visibility; title: string; text: string }[] = [
    { id: 'public', title: 'Public', text: 'Anyone with your link, and people searching on Cinna.' },
    { id: 'network', title: 'Connections only', text: 'Only people you’re connected with. Until connections open, only you.' },
    { id: 'private', title: 'Private', text: 'Only you.' },
  ];
  return (
    <div className="stack">
      <Card title="Profile visibility">
        <div className="choice-list">
          {vis.map((v) => (
            <label key={v.id} className={`choice${account.visibility === v.id ? ' on' : ''}${v.id === 'public' && account.is_minor ? ' disabled' : ''}`}>
              <input type="radio" name="vis" checked={account.visibility === v.id} disabled={v.id === 'public' && account.is_minor}
                onChange={() => run(() => api.updateProfile({ visibility: v.id }), 'Visibility updated.')} />
              <span><b>{v.title}</b><small>{v.text}</small></span>
            </label>
          ))}
        </div>
        {account.is_minor ? <p className="muted small">Profiles of members under 18 stay private for now.</p> : null}
        <Toggle checked={account.show_location} onChange={(v) => run(() => api.updateProfile({ show_location: v }), 'Saved.')} label="Show my general area on my profile" />
      </Card>
      {!account.is_minor ? (
        <Card title="Scouting">
          <p className="muted small">Cinna Scout will only open to verified scouts and coaches. Choose whether you’d like to be discoverable when it launches.</p>
          <div className="chips">
            <Chip selected={account.preferences.recruitment_preference === 'not_now'} onClick={() => run(() => api.updatePreferences({ recruitment_preference: 'not_now' }), 'Saved.')}>Not now</Chip>
            <Chip selected={account.preferences.recruitment_preference === 'open_later'} onClick={() => run(() => api.updatePreferences({ recruitment_preference: 'open_later' }), 'Saved.')}>Open to scouts when it launches</Chip>
          </div>
        </Card>
      ) : null}
      <Card title="Email from Cinna">
        <Toggle checked={account.marketing_email} onChange={(v) => run(() => api.recordConsent('marketing_email', config.privacyVersion, v), v ? 'You’ll get Cinna news.' : 'You won’t get Cinna news.')}
          label="News and launch updates" hint="Account and security emails are always sent." />
      </Card>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
    </div>
  );
}

function DataTab() {
  const { account, session, signOut } = useSession();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!account) return null;
  const usesPassword = (session?.user.app_metadata?.provider ?? 'email') === 'email';

  async function download() {
    setBusy('export');
    try {
      const data = await api.exportData();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = `cinna-data-${account!.username}-${new Date().toISOString().slice(0, 10)}.json`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError(friendly(e)); } finally { setBusy(null); }
  }
  async function destroy(e: FormEvent) {
    e.preventDefault();
    setBusy('delete'); setError(null);
    try {
      if (usesPassword) {
        const check = await sb().auth.signInWithPassword({ email: session!.user.email!, password: pw });
        if (check.error) throw new Error('Your password is incorrect.');
      }
      await removeAllMedia(account!.id).catch(() => undefined);
      await api.deleteAccount(confirm);
      await signOut('local');
      navigate('/signin?deleted=1', { replace: true });
    } catch (err) { setError(err instanceof Error && !(err as { code?: string }).code ? err.message : friendly(err)); }
    finally { setBusy(null); }
  }
  return (
    <div className="stack">
      <Card title="Download your data">
        <p className="muted small">A file with your account, profile, sports, preferences, consent history and signed-in devices.</p>
        <Button variant="ghost" onClick={download} busy={busy === 'export'}>Download my data</Button>
      </Card>
      <Card title="Delete your account" className="danger-zone">
        <p className="muted small">Deletes your account, profile, photos and settings for good, on the website and in the app. This can’t be undone.</p>
        <Button variant="danger" onClick={() => setOpen(true)}>Delete my account</Button>
      </Card>
      {error && !open ? <Notice tone="error">{error}</Notice> : null}
      <Modal open={open} title="Delete your account?" onClose={() => { setOpen(false); setError(null); }}>
        <form onSubmit={destroy} className="form">
          <p>Everything attached to <b>@{account.username}</b> is removed permanently.</p>
          <TextInput label={`Type your username (${account.username}) to confirm`} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoCapitalize="none" spellCheck={false} />
          {usesPassword ? <PasswordInput label="Your password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" variant="danger" busy={busy === 'delete'} disabled={confirm.trim().toLowerCase() !== account.username || (usesPassword && !pw)}>Delete permanently</Button>
        </form>
      </Modal>
    </div>
  );
}
