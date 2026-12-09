import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { appLink, config, siteLink } from '../lib/config';
import { label, AVAILABILITY, PLAY_STYLES } from '../lib/options';
import { displayName, useSession } from '../lib/session';
import type { Account } from '../lib/types';
import { Icon } from '../ui/icons';
import { Avatar, Card, CopyButton, Empty, LinkButton } from '../ui/kit';
import { LEVELS } from '../ui/SportsEditor';

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function completion(a: Account) {
  const items = [
    { done: !!a.avatar_path, label: 'Add a profile photo', to: '/profile/edit' },
    { done: a.sports.length > 0, label: 'Add your sports', to: '/profile/edit#sports' },
    { done: !!a.bio, label: 'Write a short bio', to: '/profile/edit' },
    { done: !!a.location_label, label: 'Add your general area', to: '/profile/edit' },
    { done: a.preferences.availability.length > 0, label: 'Say when you can play', to: '/profile/edit#when' },
  ];
  return { items, pct: Math.round((items.filter((i) => i.done).length / items.length) * 100) };
}

export function Home() {
  const { account, refreshIfStale } = useSession();
  useEffect(() => { refreshIfStale(); }, [refreshIfStale]);
  if (!account) return null;
  const { items, pct } = completion(account);
  const motor = account.preferences.motorsport_interests.length > 0 || account.sports.some((s) => s.sport_id === 'motorsport');
  const levelName = (v: string) => LEVELS.find((l) => l.value === v)?.label ?? v;

  return (
    <div className="page">
      <header className="page-head home-head">
        <Avatar path={account.avatar_path} name={displayName(account)} size={56} />
        <div>
          <p className="muted small">{new Date().toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1>{greeting()}, {account.first_name}.</h1>
        </div>
      </header>

      <div className="grid">
        {pct < 100 ? (
          <Card title="Finish your profile" action={<span className="muted small">{pct}% done</span>} className="span2">
            <div className="meter" aria-label={`Profile ${pct}% complete`}><span style={{ width: `${pct}%` }} /></div>
            <ul className="checklist">
              {items.map((i) => (
                <li key={i.label} className={i.done ? 'done' : ''}>
                  <span className="tick">{i.done ? <Icon name="check" size={14} /> : null}</span>
                  {i.done ? <span>{i.label}</span> : <Link to={i.to}>{i.label}</Link>}
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        <Card title="Upcoming games" className="span2">
          <Empty icon="events" title="No games yet" action={<LinkButton to={siteLink('discover.html')} variant="ghost">Find places to play</LinkButton>}>
            Creating and joining games on the web opens in the next stage (Sprint 3). Real courts, fields and parks are already on the map.
          </Empty>
        </Card>

        <Card title="Your sports" action={<Link to="/profile/edit#sports" className="small">Edit</Link>}>
          {account.sports.length ? (
            <ul className="sport-list">
              {account.sports.map((s) => (
                <li key={s.sport_id}>
                  <b>{s.name}</b>{s.is_primary ? <span className="pill quiet">Main</span> : null}
                  <span className="muted small">{levelName(s.skill_level)}{s.positions.length ? ' · ' + s.positions.join(', ') : ''}</span>
                </li>
              ))}
            </ul>
          ) : <Empty icon="star" title="No sports yet" action={<LinkButton to="/profile/edit#sports" variant="ghost">Add sports</LinkButton>} />}
        </Card>

        <Card title="Star Status">
          <div className="star-status">
            <span className="star-badge none"><Icon name="star" size={22} /></span>
            <div>
              <b>Not started</b>
              <p className="muted small">Bronze comes after 3 verified games. Hosting counts double. Games start counting once events open on Cinna.</p>
            </div>
          </div>
        </Card>

        <Card title="Friends & messages">
          <Empty icon="network" title="Your network starts here">
            Finding athletes, adding friends and messaging open in the next release (Sprint 2).
          </Empty>
          <div className="row-center"><CopyButton text={appLink('/signup')} label="Copy invite link" /></div>
        </Card>

        <Card title="When you play">
          {account.preferences.availability.length || account.preferences.play_styles.length ? (
            <div className="stack-sm">
              {account.preferences.availability.length ? <p>{account.preferences.availability.map((a) => label(AVAILABILITY, a)).join(' · ')}</p> : null}
              {account.preferences.play_styles.length ? <p className="muted small">Looking for: {account.preferences.play_styles.map((a) => label(PLAY_STYLES, a)).join(', ')}</p> : null}
            </div>
          ) : <Empty icon="events" title="Not set" action={<LinkButton to="/profile/edit#when" variant="ghost">Add availability</LinkButton>} />}
        </Card>

        <Card title="Cinna on iPhone">
          <div className="app-promo">
            <Icon name="phone" size={28} />
            <p className="muted small">Join the iPhone beta. Your web account will sign in to the app once it connects (Sprint 5).</p>
          </div>
          <LinkButton to={config.betaUrl} variant="ghost">Join the beta</LinkButton>
        </Card>

        {motor ? (
          <Card title="Motorsport">
            <p className="muted small">Real road courses, drag strips, ovals and karting tracks in Ontario. Garage and car clubs come later (Sprint 7).</p>
            <LinkButton to={siteLink('motorsport.html')} variant="ghost">See venues</LinkButton>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
