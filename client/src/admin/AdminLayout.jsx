import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { can, useAuth } from './auth.jsx';
import { IMG } from '../data/site.js';
import { ToastProvider } from './ui.jsx';
import InstallButton from '../components/InstallButton.jsx';
import { Badge, NotifyProvider, NotifySettings, disablePush, useNotify } from './notify.jsx';

const ITEMS = [
  ['/admin', 'Dashboard', 'dash', null, true],
  ['/admin/appointments', 'Appointments', 'calendar', 'appointments'],
  ['/admin/follow-ups', 'Follow-ups', 'clock', 'appointments'],
  ['/admin/booking-form', 'Booking form', 'form', 'settings'],
  ['/admin/posts', 'Blog posts', 'blog', 'blog'],
  ['/admin/categories', 'Blog categories', 'tag', 'categories'],
  ['/admin/staff', 'Staff & users', 'staff', 'staff'],
  ['/admin/seo', 'SEO & settings', 'globe', 'settings']
];

export default function AdminLayout() {
  return (
    <ToastProvider>
      <NotifyProvider>
        <Shell />
      </NotifyProvider>
    </ToastProvider>
  );
}

function Shell() {
  const { user, logout } = useAuth();
  const { summary } = useNotify();
  // Live counts next to sidebar items: [count, red?]
  const badge = { '/admin/appointments': [summary.newBookings, true], '/admin/follow-ups': [summary.overdueFollowUps, true] };
  const nav = useNavigate();
  const visible = ITEMS.filter(([, , , perm]) => !perm || (perm === 'admin' ? user.role === 'admin' : can(user, perm)));
  // Phone / small screens: the sidebar is a slide-in menu behind a hamburger button.
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) return undefined;
    const esc = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [menuOpen]);
  const alerts = (summary.newBookings || 0) + (summary.overdueFollowUps || 0);

  return (
    <>
      <div className={`admin${menuOpen ? ' menu-open' : ''}`}>
        <div className="admin-mbar">
          <div className="brandmini">
            <span className="b"><img src={IMG.logo} alt="" /></span>
            <div><strong>Woods Clinic</strong><div className="small" style={{ color: 'rgba(255,255,255,.7)' }}>{visible.find(([to, , , , end]) => (end ? pathname === to : pathname.startsWith(to)))?.[1] || 'Admin panel'}</div></div>
          </div>
          <button type="button" className="admin-burger" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="admin-side" onClick={() => setMenuOpen((o) => !o)}>
            <Icon name={menuOpen ? 'close' : 'menu'} size={22} />
            {!menuOpen && alerts > 0 && <span className="admin-burger-dot" aria-hidden="true">{alerts > 99 ? '99+' : alerts}</span>}
          </button>
        </div>
        <div className="admin-scrim" aria-hidden="true" onClick={() => setMenuOpen(false)} />
        <aside className="admin-side" id="admin-side">
          <div className="brandmini">
            <span className="b"><img src={IMG.logo} alt="" /></span>
            <div><strong>Woods Clinic</strong><div className="small" style={{ color: 'rgba(255,255,255,.7)' }}>{user.role === 'admin' ? 'Admin panel' : 'Staff panel'}</div></div>
          </div>
          <nav className="admin-nav" aria-label="Admin">
            {visible.map(([to, label, icon, , end]) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'active' : '')}><Icon name={icon} size={20} />{label}{badge[to] && <Badge n={badge[to][0]} danger={badge[to][1]} />}</NavLink>
            ))}
          </nav>
          <a href="/" target="_blank" rel="noreferrer" style={{ marginTop: 'auto', padding: '0 8px', fontSize: 14, color: 'var(--soft)' }}>↗ View website</a>
        </aside>
        <div className="admin-main">
          <header className="admin-top">
            <span className="muted small admin-who">Signed in as <strong style={{ color: 'var(--text)' }}>{user.name}</strong> · {user.role}</span>
            <div className="row admin-top-actions" style={{ gap: 12 }}>
              <InstallButton className="abtn secondary" label="Install app" style={{ minHeight: 38 }} />
              <NotifySettings />
              <span style={{ width: 38, height: 38, borderRadius: '50%', background: 'var(--forest)', color: '#fff', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{user.name.charAt(0)}</span>
              <button className="abtn secondary" style={{ minHeight: 38 }} onClick={async () => { await disablePush().catch(() => {}); await logout(); nav(user.role === 'admin' ? '/admin/login' : '/staff/login'); }}>Log out</button>
            </div>
          </header>
          <main className="admin-content"><Outlet /></main>
        </div>
      </div>
    </>
  );
}

export function PageHead({ title, text, children }) {
  return (
    <div className="page-head">
      <div><h1>{title}</h1>{text && <p className="muted" style={{ marginTop: 4 }}>{text}</p>}</div>
      {children && <div className="row" style={{ gap: 8 }}>{children}</div>}
    </div>
  );
}

export { Link };
