import { useEffect, useState, type ComponentType } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Cake,
  ChefHat,
  ClipboardList,
  CreditCard,
  Gift,
  Globe2,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Package,
  ShoppingBag,
  Smartphone,
  Star,
  Sun,
  Truck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useThemeMode } from '@/lib/theme';
import { BRAND_LOGO } from '@/lib/storage';
import type { ThemeMode } from '@twin-cakery/theme';

type NavItem = { to: string; label: string; icon: ComponentType<{ size?: number }>; end?: boolean };
type NavGroup = { label: string; items: NavItem[] };

const NAV: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'Sales',
    items: [
      { to: '/orders', label: 'Orders', icon: ClipboardList },
      { to: '/requests', label: 'Custom requests', icon: Cake },
      { to: '/payments', label: 'Payments', icon: CreditCard },
      { to: '/customers', label: 'Customers', icon: Users },
    ],
  },
  {
    label: 'Kitchen & delivery',
    items: [
      { to: '/production', label: 'Production', icon: ChefHat },
      { to: '/inventory', label: 'Inventory', icon: Package },
      { to: '/deliveries', label: 'Deliveries & zones', icon: Truck },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { to: '/catalogue', label: 'Products & categories', icon: ShoppingBag },
      { to: '/customer-app', label: 'Customer app', icon: Smartphone },
    ],
  },
  {
    label: 'Engagement',
    items: [
      { to: '/gift-cards', label: 'Gift cards', icon: Gift },
      { to: '/rewards', label: 'Rewards', icon: Star },
      { to: '/chat', label: 'Chat', icon: MessageSquare },
    ],
  },
  {
    label: 'Website & team',
    items: [
      { to: '/website', label: 'Website', icon: Globe2 },
      { to: '/team', label: 'Team & audit', icon: UserCog },
    ],
  },
];

const TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/orders': 'Orders',
  '/requests': 'Custom requests',
  '/payments': 'Payments',
  '/customers': 'Customers',
  '/production': 'Production',
  '/inventory': 'Inventory',
  '/deliveries': 'Deliveries & zones',
  '/catalogue': 'Products & categories',
  '/customer-app': 'Customer app',
  '/gift-cards': 'Gift cards',
  '/rewards': 'Rewards',
  '/chat': 'Chat',
  '/website': 'Website',
  '/team': 'Team & audit',
};

const THEME_OPTIONS: { mode: ThemeMode; label: string; icon: ComponentType<{ size?: number }> }[] = [
  { mode: 'system', label: 'System theme', icon: Monitor },
  { mode: 'light', label: 'Light theme', icon: Sun },
  { mode: 'dark', label: 'Dark theme', icon: Moon },
];

export function Layout() {
  const { staff, signOut } = useAuth();
  const { mode, setMode } = useThemeMode();
  const { pathname } = useLocation();
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  const title =
    TITLES[pathname] ??
    (pathname.startsWith('/orders/') ? 'Order detail' : pathname.startsWith('/chat/') ? 'Conversation' : 'Operations center');

  return (
    <div className="app-shell">
      {navOpen && <button type="button" className="nav-scrim" aria-label="Close navigation" onClick={() => setNavOpen(false)} />}
      <aside className={`sidebar ${navOpen ? 'is-open' : ''}`}>
        <div className="sidebar-head">
          <img src={BRAND_LOGO} alt="" className="brand-logo" />
          <div className="brand-text">
            <strong>Twin Cakery</strong>
            <span>Operations center</span>
          </div>
          <button type="button" className="icon-btn sidebar-close" aria-label="Close navigation" onClick={() => setNavOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {NAV.map((group) => (
            <div key={group.label} className="nav-group">
              <div className="nav-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="user-chip">
            <div className="avatar">{staff?.name.slice(0, 1).toUpperCase() ?? 'A'}</div>
            <div>
              <strong>{staff?.name ?? 'Administrator'}</strong>
              <span>Administrator</span>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="icon-btn topbar-menu" aria-label="Open navigation" onClick={() => setNavOpen(true)}>
              <Menu size={20} />
            </button>
            <div className="topbar-title">{title}</div>
          </div>
          <div className="topbar-actions">
            <div className="theme-switch" role="group" aria-label="Theme">
              {THEME_OPTIONS.map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.mode}
                    type="button"
                    className={mode === option.mode ? 'is-active' : ''}
                    aria-label={option.label}
                    title={option.label}
                    onClick={() => setMode(option.mode)}
                  >
                    <Icon size={15} />
                  </button>
                );
              })}
            </div>
          </div>
        </header>
        <main className="content">
          <Outlet />
          <footer className="page-footer">
            <span>© 2026 Twin Cakery</span>
            <span>Backend: stub · light & dark ready</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
