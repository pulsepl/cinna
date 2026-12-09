import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Icon, type IconName } from './icons';
import { Avatar, Soon, Wordmark } from './kit';
import { displayName, useSession } from '../lib/session';
import { siteLink } from '../lib/config';

export interface Section { to: string; label: string; icon: IconName; live: boolean; sprint?: number }
export const SECTIONS: Section[] = [
  { to: '/home', label: 'Home', icon: 'home', live: true },
  { to: '/discover', label: 'Discover', icon: 'discover', live: false, sprint: 3 },
  { to: '/map', label: 'Map', icon: 'map', live: false, sprint: 3 },
  { to: '/events', label: 'Events', icon: 'events', live: false, sprint: 3 },
  { to: '/network', label: 'Network', icon: 'network', live: false, sprint: 2 },
  { to: '/messages', label: 'Messages', icon: 'messages', live: false, sprint: 2 },
  { to: '/clubs', label: 'Clubs', icon: 'clubs', live: false, sprint: 3 },
  { to: '/performance', label: 'Performance', icon: 'performance', live: false, sprint: 6 },
  { to: '/competitions', label: 'Competitions', icon: 'competitions', live: false, sprint: 9 },
  { to: '/opportunities', label: 'Opportunities', icon: 'opportunities', live: false, sprint: 9 },
  { to: '/motorsport', label: 'Motorsport', icon: 'motorsport', live: false, sprint: 7 },
  { to: '/profile', label: 'My profile', icon: 'profile', live: true },
  { to: '/settings', label: 'Settings', icon: 'settings', live: true },
];

export function Shell() {
  const { account, signOut } = useSession();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  const navigate = useNavigate();
  useEffect(() => { setOpen(false); setMenu(false); }, [loc.pathname]);
  if (!account) return null;
  const isStaff = account.roles.includes('platform_admin');

  return (
    <div className={`shell${open ? ' nav-open' : ''}`}>
      <aside className="sidebar" aria-label="Main">
        <div className="side-top">
          <a href={siteLink('index.html')} className="brand" aria-label="Cinna website"><Wordmark /></a>
          <button className="icon-btn only-mobile" onClick={() => setOpen(false)} aria-label="Close menu"><Icon name="close" /></button>
        </div>
        <nav>
          {SECTIONS.map((s) => (
            <NavLink key={s.to} to={s.to} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
              <Icon name={s.icon} /><span>{s.label}</span>{s.live ? null : <Soon />}
            </NavLink>
          ))}
          {isStaff ? <NavLink to="/admin" className={({ isActive }) => `nav-item staff${isActive ? ' active' : ''}`}><Icon name="hq" /><span>Cinna HQ</span></NavLink> : null}
        </nav>
        <div className="side-foot">
          <a className="nav-item" href={siteLink('help.html')}><Icon name="shield" /><span>Help & safety</span></a>
        </div>
      </aside>
      <div className="scrim" onClick={() => setOpen(false)} />
      <div className="main">
        <header className="topbar">
          <button className="icon-btn only-mobile" onClick={() => setOpen(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <div className="search" title="Search opens with the network in Sprint 2">
            <Icon name="search" size={18} />
            <input placeholder="Search athletes, clubs and places: opens with the network" disabled aria-label="Search (coming soon)" />
          </div>
          <div className="top-actions">
            <button className="icon-btn" disabled title="Creating games and posts opens in Sprint 3" aria-label="Create (coming soon)"><Icon name="plus" /></button>
            <button className="icon-btn" disabled title="Notifications arrive with friends and messages in Sprint 2" aria-label="Notifications (coming soon)"><Icon name="bell" /></button>
            <div className="account-menu">
              <button className="account-btn" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-haspopup="menu">
                <Avatar path={account.avatar_path} name={displayName(account)} size={32} />
              </button>
              {menu ? (
                <div className="menu" role="menu">
                  <div className="menu-head"><strong>{displayName(account)}</strong><span className="muted small">@{account.username}</span></div>
                  <button role="menuitem" onClick={() => navigate('/profile')}><Icon name="profile" size={18} />My profile</button>
                  <button role="menuitem" onClick={() => navigate('/settings')}><Icon name="settings" size={18} />Settings</button>
                  <button role="menuitem" onClick={async () => { await signOut('local'); navigate('/signin'); }}><Icon name="logout" size={18} />Sign out</button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        {account.status !== 'active' ? <div className="banner warn">Your account is {account.status}. You can look around, but changes are paused. Contact support from the Help centre.</div> : null}
        <main className="content" id="content"><Outlet /></main>
      </div>
    </div>
  );
}
