import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { friendly } from '../lib/errors';
import { sb } from '../lib/supabase';
import type { Access, AdminAccount, AdminOverview, AuditEntry } from '../lib/types';
import { Button, Card, Empty, Modal, Notice, Spinner, TextInput, fmtDate } from '../ui/kit';

/** Cinna HQ: platform staff only. Every request is checked again by the database (role + second factor). */
export function Admin() {
  const [access, setAccess] = useState<Access | null>(null);
  const [hasFactor, setHasFactor] = useState(false);
  const load = useCallback(async () => {
    const [a, f] = await Promise.all([api.access(), sb().auth.mfa.listFactors()]);
    setAccess(a); setHasFactor(!!f.data?.totp.some((x) => x.status === 'verified'));
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (!access) return <div className="page"><Spinner /></div>;
  if (!access.roles.includes('platform_admin')) return <div className="page narrow"><Empty icon="lock" title="Cinna HQ is for platform staff">You don’t have access to this area.</Empty></div>;
  if (!access.is_admin) return <div className="page narrow"><StepUp hasFactor={hasFactor} onDone={load} /></div>;
  return <Dashboard />;
}

function StepUp({ hasFactor, onDone }: { hasFactor: boolean; onDone: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!hasFactor) {
    return <Empty icon="lock" title="Two-step verification required" action={<Link className="btn primary" to="/settings/security"><span>Set it up</span></Link>}>Cinna HQ only opens with a verified second factor. Set up an authenticator app first.</Empty>;
  }
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    const { data } = await sb().auth.mfa.listFactors();
    const f = data?.totp.find((x) => x.status === 'verified');
    const { error: err } = f ? await sb().auth.mfa.challengeAndVerify({ factorId: f.id, code: code.replace(/\s/g, '') }) : { error: new Error('none') };
    setBusy(false);
    if (err) { setError('That code didn’t work.'); return; }
    onDone();
  }
  return (
    <Card title="Verify to open Cinna HQ">
      <form onSubmit={submit} className="form">
        <TextInput label="6-digit code from your authenticator app" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" busy={busy}>Verify</Button>
      </form>
    </Card>
  );
}

function Bars({ data }: { data: { day: string; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <svg className="bars" viewBox={`0 0 ${data.length * 10} 60`} preserveAspectRatio="none" role="img" aria-label="Sign-ups per day, last 30 days">
      {data.map((d, i) => {
        const h = (d.count / max) * 56;
        return <rect key={d.day} x={i * 10 + 1.5} y={60 - h} width={7} height={Math.max(h, d.count ? 2 : 0.6)} rx={1.5}><title>{`${d.day}: ${d.count}`}</title></rect>;
      })}
    </svg>
  );
}

function Dashboard() {
  const [ov, setOv] = useState<AdminOverview | null>(null);
  const [q, setQ] = useState('');
  const [list, setList] = useState<{ total: number; items: AdminAccount[] } | null>(null);
  const [audit, setAudit] = useState<AuditEntry[] | null>(null);
  const [target, setTarget] = useState<{ user: AdminAccount; status: 'active' | 'restricted' | 'suspended' } | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async (search = '') => {
    try {
      const [o, l, a] = await Promise.all([api.admin.overview(), api.admin.accounts(search || null, 50, 0), api.admin.audit(30)]);
      setOv(o); setList(l); setAudit(a);
    } catch (e) { setError(friendly(e)); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  async function applyStatus(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    try { await api.admin.setStatus(target.user.id, target.status, reason); setTarget(null); setReason(''); void refresh(q); }
    catch (err) { setError(friendly(err)); }
  }
  if (error && !ov) return <div className="page"><Notice tone="error">{error}</Notice></div>;
  if (!ov || !list) return <div className="page"><Spinner label="Loading Cinna HQ" /></div>;
  const stats: [string, number | string, string?][] = [
    ['Accounts', ov.accounts], ['Email confirmed', ov.email_confirmed], ['Onboarded', ov.onboarded],
    ['New this week', ov.signups_7d], ['New this month', ov.signups_30d], ['Under 18', ov.minors], ['Restricted or suspended', ov.restricted_or_suspended],
    ['Weekly completed participations', '—', 'North Star metric. Measured from real games once events open (Sprint 3).'],
  ];
  return (
    <div className="page wide">
      <header className="page-head"><span className="eyebrow">Cinna HQ</span><h1>Platform overview</h1><p className="muted small">Live numbers from the production database · {fmtDate(ov.generated_at, { hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric' })}</p></header>
      <div className="stat-grid">{stats.map(([k, v, note]) => <div key={k} className="stat" title={note}><span className="muted small">{k}</span><b>{v}</b>{note ? <span className="muted tiny">{note}</span> : null}</div>)}</div>
      <div className="grid">
        <Card title="Sign-ups, last 30 days" className="span2"><Bars data={ov.daily_signups} /></Card>
        <Card title="Top sports">{ov.top_sports.length ? <ul className="rank">{ov.top_sports.map((s) => <li key={s.sport_id}><span>{s.name}</span><b>{s.athletes}</b></li>)}</ul> : <p className="muted small">No sports chosen yet.</p>}</Card>
      </div>
      <Card title={`Accounts (${list.total})`}>
        <form className="inline-form" onSubmit={(e) => { e.preventDefault(); void refresh(q); }}>
          <TextInput label="Search by username, name or email" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button type="submit" variant="ghost">Search</Button>
        </form>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Athlete</th><th>Email</th><th>Joined</th><th>Confirmed</th><th>Onboarded</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.items.map((u) => (
                <tr key={u.id}>
                  <td><b>@{u.username}</b><span className="muted small block">{u.name}{u.is_minor ? ' · under 18' : ''}{u.roles.length ? ' · staff' : ''}</span></td>
                  <td className="muted">{u.email}</td>
                  <td>{fmtDate(u.created_at)}</td>
                  <td>{u.email_confirmed ? '✓' : '—'}</td>
                  <td>{u.onboarded ? '✓' : '—'}</td>
                  <td><span className={`pill ${u.status === 'active' ? 'quiet' : 'warn'}`}>{u.status}</span></td>
                  <td>{u.roles.includes('platform_admin') ? null : u.status === 'active'
                    ? <Button variant="quiet" onClick={() => setTarget({ user: u, status: 'suspended' })}>Suspend</Button>
                    : <Button variant="quiet" onClick={() => setTarget({ user: u, status: 'active' })}>Restore</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Audit log">
        {audit?.length ? <ul className="audit">{audit.map((a) => <li key={a.id}><span className="muted small">{fmtDate(a.at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span><code>{a.action}</code><span>{a.actor}</span></li>)}</ul> : <p className="muted small">Nothing yet.</p>}
      </Card>
      <Modal open={!!target} title={target?.status === 'active' ? 'Restore account' : 'Suspend account'} onClose={() => setTarget(null)}>
        <form onSubmit={applyStatus} className="form">
          <p>{target?.status === 'active' ? 'Restores' : 'Pauses all changes by'} <b>@{target?.user.username}</b> and {target?.status === 'active' ? 'shows' : 'hides'} their profile. The reason is kept in the audit log.</p>
          <TextInput label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} minLength={5} required />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" variant={target?.status === 'active' ? 'primary' : 'danger'} disabled={reason.trim().length < 5}>Confirm</Button>
        </form>
      </Modal>
    </div>
  );
}
