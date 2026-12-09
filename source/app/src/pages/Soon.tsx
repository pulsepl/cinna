import { useLocation } from 'react-router-dom';
import { siteLink } from '../lib/config';
import { SECTIONS } from '../ui/Shell';
import { Icon } from '../ui/icons';
import { Card, LinkButton } from '../ui/kit';

const COPY: Record<string, { title: string; points: string[]; now?: [string, string] }> = {
  '/discover': { title: 'Discover', points: ['Public games, pickup runs, training sessions and leagues near you', 'Filters for sport, distance, date, level, price and indoor or outdoor', 'Only real events from real organizers, never filler'], now: ['See real places to play on the map', siteLink('discover.html')] },
  '/map': { title: 'Map', points: ['Courts, fields, clubs and tracks with live games', 'Private and invite-only games never appear to people who aren’t invited'], now: ['Open the public map', siteLink('discover.html')] },
  '/events': { title: 'Events', points: ['Create, join and host games, with waitlists and approvals', 'Public, friends-only, club-only, invite-only and confidential games', 'Check-in codes and verified attendance for Star Status'] },
  '/network': { title: 'Network', points: ['Search for athletes and add friends', 'Follow, mute, block and report', 'Connections-only profiles'] },
  '/messages': { title: 'Messages', points: ['Direct and group messages, game chats and club chats', 'The same conversations on the website and in the app', 'Create a game straight from a chat'] },
  '/clubs': { title: 'Clubs', points: ['Public and private clubs, teams, university communities and leagues', 'Announcements, calendars, group chat and membership approvals'] },
  '/performance': { title: 'Performance', points: ['Sport-by-sport statistics from confirmed games and official scorekeepers', 'Personal records, goals and match recaps', 'Every number shows where it came from and whether it’s verified'] },
  '/competitions': { title: 'Competitions', points: ['Tournaments, brackets, round robins and seasonal leagues', 'Free-to-play fantasy built on verified stats. No betting or cash prizes'], now: ['Read about competitions', siteLink('competitions.html')] },
  '/opportunities': { title: 'Opportunities', points: ['Cinna Scout: opt-in discovery by verified scouts, coaches and recruiters', 'Private tryouts and evaluation sessions', 'Off for members under 18 until safeguarding is in place'] },
  '/motorsport': { title: 'Motorsport', points: ['Cinna Garage: vehicle profiles, builds and track history', 'Cars & Coffee, track days, karting and car clubs, on closed courses only', 'Plates, VINs and storage locations are never required'], now: ['See Ontario motorsport venues', siteLink('motorsport.html')] },
};

export function Soon() {
  const { pathname } = useLocation();
  const section = SECTIONS.find((s) => s.to === pathname);
  const copy = COPY[pathname];
  if (!section || !copy) return null;
  return (
    <div className="page narrow">
      <header className="page-head"><span className="eyebrow">Coming in Sprint {section.sprint}</span><h1>{copy.title}</h1>
        <p className="muted">This part of Cinna is being built on the shared backend, so it will work the same on the website and in the iPhone app. Nothing here is simulated in the meantime.</p></header>
      <Card title="What it will do">
        <ul className="plain-list">{copy.points.map((p) => <li key={p}><Icon name="check" size={16} />{p}</li>)}</ul>
      </Card>
      {copy.now ? <Card title="Available today"><LinkButton to={copy.now[1]} variant="ghost">{copy.now[0]}</LinkButton></Card> : null}
    </div>
  );
}

export function NotFound() {
  return <div className="page narrow"><header className="page-head"><h1>Page not found</h1><p className="muted">That link doesn’t go anywhere.</p></header><LinkButton to="/">Go to Cinna</LinkButton></div>;
}
