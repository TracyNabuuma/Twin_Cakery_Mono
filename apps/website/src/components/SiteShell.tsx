import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ArrowUpRight, Mail, MapPin, Menu, Moon, Phone, Sun, X } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { useThemeMode } from '@/lib/theme';
import { useAsync } from '@/lib/hooks';
import { BRAND_LOGO } from '@/lib/storage';

export { ErrorBlock, LoadingBlock, Modal } from './ui';

const LINKS = [
  ['/', 'Home'],
  ['/cakes', 'Cakes'],
  ['/courses', 'Courses'],
  ['/events', 'Events'],
  ['/offers', 'Offers'],
  ['/about', 'About'],
  ['/contact', 'Contact'],
] as const;

function SiteHeader() {
  const [open, setOpen] = useState(false);
  const { name, setMode } = useThemeMode();
  const { pathname } = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <header className="site-header">
      <div className="nav-wrap">
        <Link to="/" className="brand" aria-label="Twin Cakery home">
          <img src={BRAND_LOGO} alt="" width={42} height={42} loading="eager" />
          <span className="brand-text">
            <strong>Twin Cakery</strong>
            <small>Baked with love in Kampala</small>
          </span>
        </Link>

        <nav aria-label="Main navigation" className={`nav-links ${open ? 'is-open' : ''}`}>
          {LINKS.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}>
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="nav-actions">
          <button
            type="button"
            className="icon-btn"
            aria-label={name === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={name === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setMode(name === 'dark' ? 'light' : 'dark')}
          >
            {name === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <Link to="/order" className="btn btn-primary btn-sm nav-cta">
            Order a cake <ArrowUpRight size={15} />
          </Link>
          <button
            type="button"
            className="icon-btn mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  );
}

function SiteFooter() {
  const { data: site } = useAsync(() => api.public.siteContent(), []);
  const contact = site?.contact;

  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-cta">
          <div>
            <span className="eyebrow">A little something sweet</span>
            <h2>
              Good moments deserve
              <br />
              great cake.
            </h2>
          </div>
          <div className="footer-cta-actions">
            <Link to="/order" className="btn btn-primary">
              Order a custom cake <ArrowUpRight size={16} />
            </Link>
            <Link to="/cakes" className="btn btn-outline">
              Browse the cakes
            </Link>
          </div>
        </div>

        <div className="footer-grid">
          <div>
            <div className="footer-brand">
              <img src={BRAND_LOGO} alt="" width={36} height={36} loading="eager" />
              <strong>Twin Cakery</strong>
            </div>
            <p className="footer-note">
              Celebration cakes, fresh pastries and custom bakes — for delivery, pickup or bring-to-your-car in Kampala.
            </p>
          </div>
          <div>
            <h3 className="footer-title">Explore</h3>
            <div className="footer-links">
              <Link to="/cakes">Our cakes</Link>
              <Link to="/courses">Baking courses</Link>
              <Link to="/events">Events</Link>
              <Link to="/offers">Offers</Link>
              <Link to="/about">Our story</Link>
              <Link to="/contact">Contact us</Link>
            </div>
          </div>
          <div>
            <h3 className="footer-title">Visit &amp; contact</h3>
            <div className="footer-contact">
              <span>
                <Phone size={15} /> {contact?.phone ?? '+256 700 000 000'}
              </span>
              <span>
                <Mail size={15} /> {contact?.email ?? 'hello@twincakery.ug'}
              </span>
              <span>
                <MapPin size={15} /> {contact?.address ?? 'Kampala, Uganda'}
              </span>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Twin Cakery. Baked with love.</span>
          <span>Order in the Twin Cakery app for delivery, pickup or bring-to-my-car.</span>
        </div>
      </div>
    </footer>
  );
}

export function SiteShell() {
  return (
    <>
      <SiteHeader />
      <main>
        <Outlet />
      </main>
      <SiteFooter />
    </>
  );
}

export function PageBanner({
  tag = 'Twin Cakery',
  title,
  description,
}: {
  tag?: string;
  title: string;
  description: string;
}) {
  return (
    <section className="page-banner">
      <span className="eyebrow">{tag}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </section>
  );
}
