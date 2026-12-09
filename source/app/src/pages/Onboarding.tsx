import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { appLink, config, siteLink } from '../lib/config';
import { friendly } from '../lib/errors';
import { uploadProfileImage } from '../lib/media';
import { AVAILABILITY, COMPETITIVE, MOTORSPORT, PLAY_STYLES } from '../lib/options';
import { displayName, useSession } from '../lib/session';
import type { Account, SportPick, Visibility } from '../lib/types';
import { dobProblem, usernameProblem } from '../lib/validation';
import { Icon } from '../ui/icons';
import { Avatar, Button, Chip, CopyButton, Notice, TextArea, TextInput, Toggle, Wordmark } from '../ui/kit';
import { SportsEditor, toPayload } from '../ui/SportsEditor';

type Step = 'dob' | 'photo' | 'sports' | 'where' | 'goals' | 'profile' | 'done';

export function Onboarding() {
  const { account, setAccount, signOut } = useSession();
  const navigate = useNavigate();
  const steps: Step[] = [...(account?.date_of_birth ? [] : ['dob' as Step]), 'photo', 'sports', 'where', 'goals', 'profile', 'done'];
  const [step, setStep] = useState<Step>(steps[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollIntoView({ block: 'start' }); setError(null); }, [step]);
  if (!account) return null;
  const idx = steps.indexOf(step);
  const next = () => setStep(steps[Math.min(idx + 1, steps.length - 1)]);
  const back = () => setStep(steps[Math.max(idx - 1, 0)]);
  const save = async (work: () => Promise<Account | void>) => {
    setBusy(true); setError(null);
    try { const a = await work(); if (a) setAccount(a); next(); } catch (e) { setError(e instanceof Error && !(e as { code?: string }).code ? e.message : friendly(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="onboarding" ref={top}>
      <header className="ob-top">
        <Wordmark />
        {step !== 'done' ? <span className="muted small">Step {idx + 1} of {steps.length - 1}</span> : null}
        <button className="link small" onClick={() => signOut('local')}>Sign out</button>
      </header>
      {step !== 'done' ? <div className="ob-progress" aria-hidden="true"><span style={{ width: `${((idx + 1) / (steps.length - 1)) * 100}%` }} /></div> : null}
      <div className="ob-body">
        {step === 'dob' ? <DobStep busy={busy} onSave={(d) => save(() => api.setDateOfBirth(d))} /> : null}
        {step === 'photo' ? <PhotoStep account={account} busy={busy} onSave={(f) => save(() => uploadProfileImage(account, 'avatar', f))} onSkip={next} /> : null}
        {step === 'sports' ? <SportsStep account={account} busy={busy} onSave={(v) => save(() => api.setSports(toPayload(v)))} onBack={back} /> : null}
        {step === 'where' ? <WhereStep account={account} busy={busy} onBack={back} onSkip={next}
          onSave={(loc, show, avail, km) => save(async () => { await api.updateProfile({ location_label: loc || null, show_location: show }); return api.updatePreferences({ availability: avail, travel_km: km }); })} /> : null}
        {step === 'goals' ? <GoalsStep account={account} busy={busy} onBack={back} onSkip={next} onSave={(p) => save(() => api.updatePreferences(p))} /> : null}
        {step === 'profile' ? <ProfileStep account={account} busy={busy} onBack={back}
          onSave={(p) => save(async () => { await api.updateProfile(p); return api.completeOnboarding(); })} /> : null}
        {step === 'done' ? <DoneStep account={account} onGo={() => navigate('/home', { replace: true })} /> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
      </div>
    </div>
  );
}

function StepHead({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return <div className="ob-head"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p className="muted">{sub}</p></div>;
}
function Nav({ busy, onBack, onSkip, cta = 'Continue', disabled }: { busy: boolean; onBack?: () => void; onSkip?: () => void; cta?: string; disabled?: boolean }) {
  return (
    <div className="ob-nav">
      {onBack ? <Button type="button" variant="quiet" onClick={onBack}>Back</Button> : <span />}
      <div className="ob-nav-right">
        {onSkip ? <Button type="button" variant="ghost" onClick={onSkip}>Skip for now</Button> : null}
        <Button type="submit" busy={busy} disabled={disabled}>{cta}</Button>
      </div>
    </div>
  );
}

function DobStep({ busy, onSave }: { busy: boolean; onSave: (d: string) => void }) {
  const [dob, setDob] = useState('');
  const problem = dob ? dobProblem(dob, config.minAge) : null;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!problem && dob) onSave(dob); }}>
      <StepHead eyebrow="Before we start" title="When were you born?" sub="Cinna uses this to keep younger members safe. It’s never shown on your profile." />
      <TextInput label="Date of birth" type="date" value={dob} onChange={(e) => setDob(e.target.value)} error={problem} />
      <Nav busy={busy} disabled={!dob || !!problem} />
    </form>
  );
}

function PhotoStep({ account, busy, onSave, onSkip }: { account: Account; busy: boolean; onSave: (f: File) => void; onSkip: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => { if (!file) return; const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u); }, [file]);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (file) onSave(file); else onSkip(); }}>
      <StepHead eyebrow="Welcome to Cinna" title={`Hi ${account.first_name}. Add a profile photo.`} sub="A clear photo helps the people you play with recognise you. Photos are cleaned of location data before they leave your device." />
      <label className="photo-drop">
        {preview ? <img src={preview} alt="Your new profile photo" /> : <Avatar path={account.avatar_path} name={displayName(account)} size={120} />}
        <span className="btn ghost"><Icon name="camera" size={18} /><span>{file ? 'Choose a different photo' : 'Choose a photo'}</span></span>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={(e) => setFile(e.target.files?.[0] ?? null)} hidden />
      </label>
      <Nav busy={busy} onSkip={onSkip} cta={file ? 'Save photo' : 'Continue'} />
    </form>
  );
}

function SportsStep({ account, busy, onSave, onBack }: { account: Account; busy: boolean; onSave: (v: SportPick[]) => void; onBack: () => void }) {
  const [picks, setPicks] = useState<SportPick[]>(account.sports);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(picks); }}>
      <StepHead eyebrow="Your sports" title="What do you play?" sub="Choose your sports and your level in each. Your main sport leads your profile." />
      <SportsEditor value={picks} onChange={setPicks} />
      <Nav busy={busy} onBack={onBack} cta={picks.length ? 'Continue' : 'Continue without sports'} />
    </form>
  );
}

function WhereStep({ account, busy, onSave, onBack, onSkip }: { account: Account; busy: boolean; onBack: () => void; onSkip: () => void;
  onSave: (loc: string, show: boolean, avail: string[], km: number) => void }) {
  const [loc, setLoc] = useState(account.location_label ?? '');
  const [show, setShow] = useState(account.show_location);
  const [avail, setAvail] = useState<string[]>(account.preferences.availability);
  const [km, setKm] = useState(account.preferences.travel_km ?? 10);
  const flip = (id: string) => setAvail(avail.includes(id) ? avail.filter((x) => x !== id) : [...avail, id]);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(loc.trim(), show, avail, km); }}>
      <StepHead eyebrow="Where and when" title="Where do you usually play?" sub="A neighbourhood or city is plenty. Cinna never shows your exact location." />
      <TextInput label="General area" placeholder="e.g. Old East Village, London" value={loc} onChange={(e) => setLoc(e.target.value)} maxLength={80} />
      <Toggle checked={show} onChange={setShow} label="Show my area on my profile" hint="Turn off to keep it for recommendations only." />
      <h3 className="ob-sub">When are you free to play?</h3>
      <div className="chips">{AVAILABILITY.map((a) => <Chip key={a.id} selected={avail.includes(a.id)} onClick={() => flip(a.id)}>{a.label}</Chip>)}</div>
      <h3 className="ob-sub">How far will you travel? <span className="muted">{km} km</span></h3>
      <input className="range" type="range" min={1} max={50} value={km} onChange={(e) => setKm(Number(e.target.value))} aria-label="Travel distance in kilometres" />
      <Nav busy={busy} onBack={onBack} onSkip={onSkip} />
    </form>
  );
}

function GoalsStep({ account, busy, onSave, onBack, onSkip }: { account: Account; busy: boolean; onBack: () => void; onSkip: () => void;
  onSave: (p: Partial<Account['preferences']>) => void }) {
  const pr = account.preferences;
  const [styles, setStyles] = useState<string[]>(pr.play_styles);
  const [level, setLevel] = useState(pr.competitive_level);
  const [motor, setMotor] = useState<string[]>(pr.motorsport_interests);
  const [motorOn, setMotorOn] = useState(pr.motorsport_interests.length > 0 || account.sports.some((s) => s.sport_id === 'motorsport'));
  const [recruit, setRecruit] = useState(pr.recruitment_preference);
  const flip = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave({ play_styles: styles, competitive_level: level, motorsport_interests: motorOn ? motor : [], ...(account.is_minor ? {} : { recruitment_preference: recruit }) }); }}>
      <StepHead eyebrow="What you’re after" title="What are you looking for?" sub="This shapes what Cinna suggests to you. Pick as many as you like." />
      <div className="chips">{PLAY_STYLES.map((s) => <Chip key={s.id} selected={styles.includes(s.id)} onClick={() => flip(styles, setStyles, s.id)}>{s.label}</Chip>)}</div>
      <h3 className="ob-sub">Do you play to compete or for fun?</h3>
      <div className="chips">{COMPETITIVE.map((c) => <Chip key={c.id} selected={level === c.id} onClick={() => setLevel(c.id as typeof level)}>{c.label}</Chip>)}</div>
      <Toggle checked={motorOn} onChange={setMotorOn} label="I’m into cars and motorsport" hint="Track days, karting and Cars & Coffee, on closed courses only." />
      {motorOn ? <div className="chips">{MOTORSPORT.map((m) => <Chip key={m.id} selected={motor.includes(m.id)} onClick={() => flip(motor, setMotor, m.id)}>{m.label}</Chip>)}</div> : null}
      {!account.is_minor ? (
        <>
          <h3 className="ob-sub">Scouting</h3>
          <p className="muted small">Cinna Scout opens later, only for verified scouts and coaches. Choose whether you’d like to be discoverable then. You can change this any time.</p>
          <div className="chips">
            <Chip selected={recruit === 'not_now'} onClick={() => setRecruit('not_now')}>Not now</Chip>
            <Chip selected={recruit === 'open_later'} onClick={() => setRecruit('open_later')}>Open to scouts when it launches</Chip>
          </div>
        </>
      ) : null}
      <Nav busy={busy} onBack={onBack} onSkip={onSkip} />
    </form>
  );
}

function ProfileStep({ account, busy, onSave, onBack }: { account: Account; busy: boolean; onBack: () => void;
  onSave: (p: { username?: string; display_name: string | null; bio: string | null; visibility: Visibility }) => void }) {
  const [username, setUsername] = useState(account.username);
  const [state, setState] = useState<'same' | 'checking' | 'free' | 'taken'>('same');
  const [display, setDisplay] = useState(account.display_name ?? '');
  const [bio, setBio] = useState(account.bio ?? '');
  const [vis, setVis] = useState<Visibility>(account.visibility);
  const problem = username === account.username ? null : usernameProblem(username);
  useEffect(() => {
    if (username === account.username) { setState('same'); return; }
    if (usernameProblem(username)) return;
    setState('checking');
    const t = setTimeout(() => api.usernameAvailable(username).then((ok) => setState(ok ? 'free' : 'taken')), 350);
    return () => clearTimeout(t);
  }, [username, account.username]);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (problem || state === 'taken' || state === 'checking') return;
      onSave({ ...(username !== account.username ? { username } : {}), display_name: display.trim() || null, bio: bio.trim() || null, visibility: vis }); }}>
      <StepHead eyebrow="Your profile" title="How should people find you?" sub="You can edit all of this later from your profile." />
      <TextInput label="Username" value={username} maxLength={24} autoCapitalize="none" spellCheck={false}
        onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
        error={problem ?? (state === 'taken' ? 'That username is taken.' : null)}
        hint={state === 'free' ? <span className="ok">✓ Available</span> : state === 'checking' ? 'Checking…' : 'Your profile link: ' + appLink('/u/' + username).replace(/^https?:\/\//, '')} />
      <TextInput label="Display name (optional)" placeholder={`${account.first_name} ${account.last_name}`} value={display} onChange={(e) => setDisplay(e.target.value)} maxLength={60} />
      <TextArea label="Bio (optional)" placeholder="Point guard. Weeknight runs. Always down for doubles." value={bio} onChange={(e) => setBio(e.target.value)} max={300} count={bio.length} rows={3} />
      <h3 className="ob-sub">Who can see your profile?</h3>
      <div className="choice-list">
        <label className={`choice${vis === 'public' ? ' on' : ''}${account.is_minor ? ' disabled' : ''}`}>
          <input type="radio" name="vis" checked={vis === 'public'} disabled={account.is_minor} onChange={() => setVis('public')} />
          <span><b>Public</b><small>Anyone with your link, and people searching on Cinna.</small></span>
        </label>
        <label className={`choice${vis === 'network' ? ' on' : ''}`}>
          <input type="radio" name="vis" checked={vis === 'network'} onChange={() => setVis('network')} />
          <span><b>Connections only</b><small>Only people you’re connected with. Connections open in the next release.</small></span>
        </label>
        <label className={`choice${vis === 'private' ? ' on' : ''}`}>
          <input type="radio" name="vis" checked={vis === 'private'} onChange={() => setVis('private')} />
          <span><b>Private</b><small>Only you.</small></span>
        </label>
      </div>
      {account.is_minor ? <p className="muted small">Profiles of members under 18 stay private while Cinna’s safety tools for younger athletes are built.</p> : null}
      <Nav busy={busy} onBack={onBack} cta="Finish" />
    </form>
  );
}

function DoneStep({ account, onGo }: { account: Account; onGo: () => void }) {
  const motor = account.preferences.motorsport_interests.length > 0;
  return (
    <div className="ob-done">
      <span className="eyebrow">You’re in</span>
      <h1>Welcome to Cinna, {account.first_name}.</h1>
      <p className="muted">Your account is ready. Games, friends and messages are switching on in stages; here’s how to get your first game in today.</p>
      <ol className="first-steps">
        <li><span className="n">1</span><div><b>Get the iPhone app</b><p className="muted small">Join the beta to find and host games on your phone.</p></div><a className="btn ghost" href={config.betaUrl}><span>Join the beta</span></a></li>
        <li><span className="n">2</span><div><b>Find a place to play</b><p className="muted small">Real courts, fields and parks on the map.</p></div><a className="btn ghost" href={siteLink('discover.html')}><span>Open the map</span></a></li>
        <li><span className="n">3</span><div><b>Bring your crew</b><p className="muted small">Invite the people you already play with.</p></div><CopyButton text={appLink('/signup')} label="Copy invite link" /></li>
        {motor ? <li><span className="n">4</span><div><b>Motorsport venues</b><p className="muted small">Tracks, drag strips and karting in Ontario.</p></div><a className="btn ghost" href={siteLink('motorsport.html')}><span>See venues</span></a></li> : null}
      </ol>
      <Button onClick={onGo}>Go to my dashboard</Button>
    </div>
  );
}
