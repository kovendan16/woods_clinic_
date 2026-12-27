import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import Icon from './Icons.jsx';
import InstallButton from './InstallButton.jsx';
import { CLINIC, IMG, SERVICES, GOOGLE_PLACE } from '../data/site.js';

const NAV = [
  ['/', 'Home'],
  ['/about', 'About Us'],
  ['/#services', 'Services'],
  ['/clinic', 'Our Clinic'],
  ['/#stories', 'Patient Stories'],
  ['resources', 'Resources', [['/insights', 'Insights', 'Health videos from Dr Mercy'], ['/blog', 'Blog', 'Articles on health and wellbeing']]],
  ['/contact', 'Contact']
];

function Brand() {
  return (
    <Link to="/" className="brand" aria-label="Woods Clinic home">
      <img src={IMG.logo} alt="" />
      <span>Woods <span>Clinic</span></span>
    </Link>
  );
}

/** Header drop-down (e.g. Resources → Insights). Opens on hover, focus or click; Esc closes. */
function NavMenu({ label, items, active }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <div className={`nav-menu${open ? ' open' : ''}`} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
      <button type="button" className={active ? 'active' : ''} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        {label} <Icon name="chevron" size={14} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
      </button>
      <div className="nav-drop" role="menu">
        {items.map(([to, l, hint]) => (
          <Link key={to} to={to} role="menuitem"><strong>{l}</strong>{hint && <span>{hint}</span>}</Link>
        ))}
      </div>
    </div>
  );
}

export function Header() {
  const [open, setOpen] = useState(false);
  const { pathname, hash, key } = useLocation();
  // Close the menu after any navigation, including same-page links such as /#services.
  useEffect(() => setOpen(false), [pathname, hash, key]);
  const isActive = (to) => {
    if (to === '/#services') return pathname.startsWith('/services/') || (pathname === '/' && hash === '#services');
    if (to.includes('#')) return false;
    return to === '/' ? pathname === '/' && hash !== '#services' : pathname.startsWith(to);
  };

  return (
    <>
      <div className="topbar">
        <div className="wrap">
          <div className="row" style={{ gap: 20 }}>
            <a href={CLINIC.tel}><Icon name="phone" size={14} />{CLINIC.phone}</a>
            <span className="hide-sm row" style={{ gap: 6 }}><Icon name="clock" size={14} />{CLINIC.hoursShort}</span>
          </div>
          <div className="social">
            <InstallButton className="topbar-install" label="Install app" />
            <span className="hide-sm">Follow us</span>
            <a href={CLINIC.instagram} target="_blank" rel="noreferrer" aria-label="Instagram"><Icon name="insta" size={14} /></a>
            <a className="hide-xs" href={CLINIC.youtube} target="_blank" rel="noreferrer" aria-label="YouTube"><Icon name="youtube" size={14} /></a>
            <a href={CLINIC.whatsapp} target="_blank" rel="noreferrer" aria-label="WhatsApp"><Icon name="chat" size={14} /></a>
            <a className="hide-xs" href={CLINIC.reviews} target="_blank" rel="noreferrer" aria-label="Google reviews"><Icon name="star" size={14} /></a>
          </div>
        </div>
      </div>
      <header className="site-header">
        <div className="wrap bar">
          <Brand />
          <nav className="nav" aria-label="Main">
            {NAV.map(([to, label, children]) => (children
              ? <NavMenu key={to} label={label} items={children} active={children.some(([c]) => pathname.startsWith(c))} />
              : <NavLink key={to} to={to} className={() => (isActive(to) ? 'active' : '')} end={to === '/'}>{label}</NavLink>
            ))}
          </nav>
          <Link to="/contact#book" className="btn btn-lime btn-sm">Book an Appointment</Link>
          <button className="menu-btn" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>
            <Icon name={open ? 'close' : 'menu'} />
          </button>
        </div>
        <nav className={`mobile-nav${open ? ' open' : ''}`} aria-label="Mobile" onClick={(e) => { if (e.target.closest('a')) setOpen(false); }}>
          {NAV.map(([to, label, children]) => (children
            ? <div key={to} className="mobile-group"><span>{label}</span>{children.map(([c, l]) => <Link key={c} to={c}>{l}</Link>)}</div>
            : <Link key={to} to={to}>{label}</Link>
          ))}
          <Link to="/contact#book" className="btn btn-lime" style={{ marginTop: 12 }}>Book an Appointment</Link>
          <InstallButton className="btn btn-outline" label="Install the Woods Clinic app" style={{ marginTop: 8, justifyContent: 'center' }} />
        </nav>
      </header>
    </>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="cols">
          <div className="stack" style={{ gap: 16 }}>
            <div className="row" style={{ gap: 12 }}>
              <span className="logo-badge"><img src={IMG.logo} alt="" /></span>
              <strong style={{ color: '#fff', fontSize: 18 }}>Woods Clinic</strong>
            </div>
            <p style={{ fontSize: 15 }}>Holistic care for body and mind through Bach flower medicine and homeopathy, supported by physiotherapy, acupuncture and yoga therapy.</p>
            <div className="row" style={{ gap: 10 }}>
              <a className="round" href={CLINIC.instagram} target="_blank" rel="noreferrer" aria-label="Instagram"><Icon name="insta" size={16} /></a>
              <a className="round" href={CLINIC.whatsapp} target="_blank" rel="noreferrer" aria-label="WhatsApp"><Icon name="chat" size={16} /></a>
              <a className="round" href={CLINIC.youtube} target="_blank" rel="noreferrer" aria-label="YouTube"><Icon name="youtube" size={16} /></a>
            </div>
            <InstallButton className="btn btn-lime btn-sm" label="Install our app" style={{ alignSelf: 'flex-start' }} />
          </div>
          <div>
            <h3>Navigation</h3>
            <ul>
              <li><Link to="/">Home</Link></li>
              <li><Link to="/about">About Us</Link></li>
              <li><Link to="/#services">Services</Link></li>
              <li><Link to="/clinic">Our Clinic</Link></li>
              <li><Link to="/about#doctors">Our Doctors</Link></li>
              <li><Link to="/insights">Insights</Link></li>
              <li><Link to="/blog">Blog</Link></li>
              <li><Link to="/contact">Contact</Link></li>
            </ul>
          </div>
          <div>
            <h3>Services</h3>
            <ul>{SERVICES.map((s) => <li key={s.slug}><Link to={`/services/${s.slug}`}>{s.short}</Link></li>)}</ul>
          </div>
          <div>
            <h3>Contact</h3>
            <ul>
              <li className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><Icon name="phone" size={15} /><a href={CLINIC.tel} style={{ textDecoration: 'underline' }}>{CLINIC.phone}</a></li>
              <li className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><Icon name="chat" size={15} /><a href={CLINIC.whatsapp} style={{ textDecoration: 'underline' }}>WhatsApp us</a></li>
              <li className="row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'nowrap' }}><Icon name="pin" size={15} style={{ marginTop: 4, flex: 'none' }} /><span>{CLINIC.address}</span></li>
              <li className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><Icon name="clock" size={15} />{CLINIC.hours}</li>
            </ul>
            <div className="footer-map">
              <iframe title="Woods Clinic location on Google Maps" src={`https://www.google.com/maps?q=${encodeURIComponent(GOOGLE_PLACE)}&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            </div>
            <a href={CLINIC.maps} target="_blank" rel="noreferrer" className="row" style={{ gap: 6, marginTop: 10, fontSize: 14, textDecoration: 'underline' }}><Icon name="pin" size={14} />Get directions</a>
          </div>
        </div>
        <div className="bottom">
          <span>© {new Date().getFullYear()} Woods Clinic. All rights reserved.</span>
          <span className="row" style={{ gap: 18 }}>
            <a href={CLINIC.reviews} target="_blank" rel="noreferrer">Google reviews</a>
            <Link to="/staff/login">Staff login</Link>
            <Link to="/privacy-policy">Privacy Policy</Link>
            <Link to="/terms-and-conditions">Terms and Conditions</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}

/**
 * The element for #id. For #book on phones, where the green intro box sits above the form,
 * this is the form itself, so people land on the first field instead of scrolling past the intro.
 */
function hashTarget(id) {
  const el = document.getElementById(id);
  if (id !== 'book' || !el) return el;
  const side = el.querySelector('.booking .side');
  const form = el.querySelector('.booking .main');
  return side && form && form.getBoundingClientRect().top >= side.getBoundingClientRect().bottom ? form : el;
}

/** Scrolls to #hash after navigation (e.g. /about#doctors), or to the top. */
function ScrollManager() {
  const { pathname, hash, key } = useLocation();
  useEffect(() => {
    if (hash) {
      const t = setTimeout(() => hashTarget(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
      return () => clearTimeout(t);
    }
    window.scrollTo(0, 0);
  }, [pathname, hash, key]); // key: clicking "Services" again while already there still scrolls
  return null;
}

export default function SiteLayout() {
  return (
    <>
      <ScrollManager />
      <a href="#main" className="sr-only">Skip to content</a>
      <Header />
      <main id="main"><Outlet /></main>
      <Footer />
      <a className="float-wa" href={CLINIC.whatsapp} target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp"><Icon name="chat" size={22} /></a>
      <Link className="btn btn-lime btn-sm float-book" to="/contact#book"><Icon name="calendar" size={16} />Book now</Link>
    </>
  );
}
