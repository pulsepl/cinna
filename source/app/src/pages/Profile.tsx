import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { appLink } from '../lib/config';
import { friendly } from '../lib/errors';
import { removeProfileImage, uploadProfileImage, useSignedUrl } from '../lib/media';
import { AVAILABILITY, label } from '../lib/options';
import { displayName, useSession } from '../lib/session';
import type { Account, PublicProfile, SportPick } from '../lib/types';
import { Icon } from '../ui/icons';
import { Avatar, Button, Card, Chip, CopyButton, Empty, LinkButton, Notice, Spinner, TextArea, TextInput, Toggle } from '../ui/kit';
import { LEVELS, SportsEditor, toPayload } from '../ui/SportsEditor';

const levelName = (v: string) => LEVELS.find((l) => l.value === v)?.label ?? v;

function Cover({ path }: { path: string | null }) {
  const url = useSignedUrl(path);
  return <div className="cover" style={url ? { backgroundImage: `url("${url}")` } : undefined} />;
}

function ProfileView({ p, account, actions }: { p: PublicProfile; account?: Account | null; actions?: React.ReactNode }) {
  type Tab = 'overview' | 'activity' | 'career' | 'stats' | 'clubs' | 'garage';
  const [tab, setTab] = useState<Tab>('overview');
  const motor = account ? account.preferences.motorsport_interests.length > 0 : p.sports.some((s) => s.sport_id === 'motorsport');
  const tabs = [['overview', 'Overview'], ['activity', 'Activity'], ['career', 'Career'], ['stats', 'Statistics'], ['clubs', 'Teams & clubs'], ...(motor ? [['garage', 'Garage']] : [])] as const;
  return (
    <div className="profile">
      <Cover path={p.cover_path} />
      <div className="profile-head">
        <Avatar path={p.avatar_path} name={p.display_name} size={112} />
        <div className="profile-id">
          <h1>{p.display_name}</h1>
          <p className="muted">@{p.username}{p.location_label ? <> · <Icon name="pin" size={14} /> {p.location_label}</> : null}</p>
          <p className="muted small">Member since {new Date(p.member_since + '-01').toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })}</p>
        </div>
        <div className="profile-actions">{actions}</div>
      </div>
      {p.bio ? <p className="bio">{p.bio}</p> : null}
      {p.sports.length ? <div className="chips static">{p.sports.map((s: SportPick) => <span key={s.sport_id} className={`chip static${s.is_primary ? ' selected' : ''}`}>{s.name} · {levelName(s.skill_level)}</span>)}</div> : null}
      <nav className="tabs" role="tablist">{tabs.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id as Tab)}>{name}</button>)}</nav>
      {tab === 'overview' ? (
        <div className="grid">
          <Card title="Sports">
            {p.sports.length ? <ul className="sport-list">{p.sports.map((s) => <li key={s.sport_id}><b>{s.name}</b>{s.is_primary ? <span className="pill quiet">Main</span> : null}<span className="muted small">{levelName(s.skill_level)}{s.positions.length ? ' · ' + s.positions.join(', ') : ''}</span></li>)}</ul>
              : <p className="muted small">No sports added yet.</p>}
          </Card>
          {account ? (
            <Card title="Availability (only you see this)">
              {account.preferences.availability.length ? <p>{account.preferences.availability.map((a) => label(AVAILABILITY, a)).join(' · ')}</p> : <p className="muted small">Not set.</p>}
            </Card>
          ) : null}
          <Card title="Star Status"><p className="muted small">Earned by playing and hosting verified games. Counting starts when events open on Cinna.</p></Card>
        </div>
      ) : null}
      {tab === 'activity' ? <Empty icon="messages" title="No posts yet">Posts, photos and game recaps arrive with the social network (Sprint 2).</Empty> : null}
      {tab === 'career' ? <Empty icon="opportunities" title="Career history">Teams, seasons and achievements can be added in a later release.</Empty> : null}
      {tab === 'stats' ? <Empty icon="performance" title="No verified statistics">Statistics come from confirmed games and official scorekeepers, not self-reported numbers (Sprint 6).</Empty> : null}
      {tab === 'clubs' ? <Empty icon="clubs" title="No teams or clubs">Clubs and teams open with events (Sprint 3).</Empty> : null}
      {tab === 'garage' ? <Empty icon="motorsport" title="Cinna Garage">Vehicle profiles, builds and track history open with motorsport (Sprint 7). Plates, VINs and storage locations will never be required.</Empty> : null}
    </div>
  );
}

const asPublic = (a: Account): PublicProfile => ({
  id: a.id, username: a.username, first_name: a.first_name, last_name: a.last_name, display_name: displayName(a), bio: a.bio,
  location_label: a.location_label, avatar_path: a.avatar_path, cover_path: a.cover_path, sports: a.sports,
  member_since: a.created_at.slice(0, 7), is_self: true, visibility: a.visibility,
});

export function MyProfile() {
  const { account, refreshIfStale } = useSession();
  useEffect(() => { refreshIfStale(); }, [refreshIfStale]);
  if (!account) return null;
  const link = appLink('/u/' + account.username);
  return (
    <div className="page">
      <ProfileView p={asPublic(account)} account={account} actions={<>
        <LinkButton to="/profile/edit" variant="ghost">Edit profile</LinkButton>
        {account.visibility === 'public' ? <CopyButton text={link} label="Share profile" /> : null}
      </>} />
      <p className="muted small vis-note"><Icon name="lock" size={14} /> {account.visibility === 'public' ? 'Your profile is public: anyone with the link can see it.' : account.visibility === 'network' ? 'Only your connections will see your profile (connections open soon). For now, only you can see it.' : 'Your profile is private. Only you can see it.'} <Link to="/settings/privacy">Change</Link></p>
    </div>
  );
}

export function PublicProfilePage() {
  const { username = '' } = useParams();
  const { session } = useSession();
  const [p, setP] = useState<PublicProfile | null | undefined>(undefined);
  useEffect(() => { setP(undefined); api.getProfile(username).then(setP).catch(() => setP(null)); }, [username, session?.user.id]);
  if (p === undefined) return <div className="page"><Spinner /></div>;
  if (p === null) {
    return (
      <div className="page narrow">
        <Empty icon="lock" title="This profile isn’t available" action={session ? <LinkButton to="/home" variant="ghost">Back to Cinna</LinkButton> : <LinkButton to="/signup">Join Cinna</LinkButton>}>
          It may be private, or the link may be wrong.
        </Empty>
      </div>
    );
  }
  return <div className="page"><ProfileView p={p} actions={p.is_self ? <LinkButton to="/profile/edit" variant="ghost">Edit profile</LinkButton> : !session ? <LinkButton to="/signup">Join Cinna</LinkButton> : <Button variant="ghost" disabled title="Connections open in Sprint 2">Connect · soon</Button>} /></div>;
}

export function EditProfile() {
  const { account, setAccount } = useSession();
  const navigate = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState(() => ({
    first_name: account?.first_name ?? '', last_name: account?.last_name ?? '', display_name: account?.display_name ?? '',
    bio: account?.bio ?? '', location_label: account?.location_label ?? '', show_location: account?.show_location ?? true,
  }));
  const [sports, setSports] = useState<SportPick[]>(account?.sports ?? []);
  const [avail, setAvail] = useState<string[]>(account?.preferences.availability ?? []);
  const [busy, setBusy] = useState(false);
  const [media, setMedia] = useState<'avatar' | 'cover' | null>(null);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  useEffect(() => { if (loc.hash) document.getElementById(loc.hash.slice(1))?.scrollIntoView({ block: 'start' }); }, [loc.hash]);
  if (!account) return null;

  async function onFile(kind: 'avatar' | 'cover', file: File | undefined) {
    if (!file || !account) return;
    setMedia(kind); setMsg(null);
    try { setAccount(await uploadProfileImage(account, kind, file)); setMsg({ tone: 'ok', text: kind === 'avatar' ? 'Profile photo updated.' : 'Cover updated.' }); }
    catch (e) { setMsg({ tone: 'error', text: e instanceof Error && !(e as { code?: string }).code ? e.message : friendly(e) }); }
    finally { setMedia(null); }
  }
  async function onRemove(kind: 'avatar' | 'cover') {
    if (!account) return;
    setMedia(kind);
    try { setAccount(await removeProfileImage(account, kind)); } catch (e) { setMsg({ tone: 'error', text: friendly(e) }); } finally { setMedia(null); }
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await api.updateProfile({ first_name: f.first_name.trim(), last_name: f.last_name.trim(), display_name: f.display_name.trim() || null,
        bio: f.bio.trim() || null, location_label: f.location_label.trim() || null, show_location: f.show_location });
      await api.setSports(toPayload(sports));
      setAccount(await api.updatePreferences({ availability: avail }));
      navigate('/profile');
    } catch (err) { setMsg({ tone: 'error', text: friendly(err) }); }
    finally { setBusy(false); }
  }
  const set = (k: keyof typeof f, v: string | boolean) => setF((s) => ({ ...s, [k]: v }));

  return (
    <form className="page narrow" onSubmit={save}>
      <header className="page-head"><h1>Edit profile</h1><p className="muted">Changes show on the website now, and in the iPhone app once it connects.</p></header>
      <Card title="Photos">
        <div className="media-row">
          <Avatar path={account.avatar_path} name={displayName(account)} size={88} />
          <div className="stack-sm">
            <label className="btn ghost"><Icon name="camera" size={18} /><span>{media === 'avatar' ? 'Uploading…' : account.avatar_path ? 'Change photo' : 'Add photo'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden disabled={!!media} onChange={(e) => onFile('avatar', e.target.files?.[0])} /></label>
            {account.avatar_path ? <button type="button" className="link small" onClick={() => onRemove('avatar')}>Remove photo</button> : null}
          </div>
        </div>
        <div className="media-row">
          <div className="cover-thumb"><Cover path={account.cover_path} /></div>
          <div className="stack-sm">
            <label className="btn ghost"><Icon name="camera" size={18} /><span>{media === 'cover' ? 'Uploading…' : account.cover_path ? 'Change cover' : 'Add cover'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden disabled={!!media} onChange={(e) => onFile('cover', e.target.files?.[0])} /></label>
            {account.cover_path ? <button type="button" className="link small" onClick={() => onRemove('cover')}>Remove cover</button> : null}
          </div>
        </div>
        <p className="muted small">Photos are resized and cleaned of location data on your device before upload.</p>
      </Card>
      <Card title="About you">
        <div className="row2">
          <TextInput label="First name" value={f.first_name} onChange={(e) => set('first_name', e.target.value)} maxLength={50} required />
          <TextInput label="Last name" value={f.last_name} onChange={(e) => set('last_name', e.target.value)} maxLength={50} required />
        </div>
        <TextInput label="Display name (optional)" value={f.display_name} onChange={(e) => set('display_name', e.target.value)} maxLength={60} placeholder={`${f.first_name} ${f.last_name}`} />
        <TextArea label="Bio" value={f.bio} onChange={(e) => set('bio', e.target.value)} max={300} count={f.bio.length} rows={3} />
        <TextInput label="General area" value={f.location_label} onChange={(e) => set('location_label', e.target.value)} maxLength={80} placeholder="e.g. Old East Village, London" />
        <Toggle checked={f.show_location} onChange={(v) => set('show_location', v)} label="Show my area on my profile" />
        <p className="muted small">Username, email and password are in <Link to="/settings/account">Settings</Link>.</p>
      </Card>
      <Card title="Sports"><div id="sports" /><SportsEditor value={sports} onChange={setSports} /></Card>
      <Card title="When you can play"><div id="when" />
        <div className="chips">{AVAILABILITY.map((a) => <Chip key={a.id} selected={avail.includes(a.id)} onClick={() => setAvail(avail.includes(a.id) ? avail.filter((x) => x !== a.id) : [...avail, a.id])}>{a.label}</Chip>)}</div>
      </Card>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <div className="form-actions"><LinkButton to="/profile" variant="quiet">Cancel</LinkButton><Button type="submit" busy={busy}>Save profile</Button></div>
    </form>
  );
}
