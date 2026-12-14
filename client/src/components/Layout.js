import { Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Outlet, NavLink, Link, useLocation } from 'react-router-dom';
import { Bell, BookOpen, Camera, ChevronRight, LayoutGrid, Leaf, Plus, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { dateKey, timeKey } from '../utils/mealDate';
import { FoodSticker } from './ProfileSky';
import Brand from './Brand';
import { ProfileAvatar } from './ProfileIdentity';
import RouteLoading from './RouteLoading';
import MobileNavigation from './MobileNavigation';
import { preloadRoute } from '../utils/routeLoaders';
import useReducedMotion from '../hooks/useReducedMotion';

const navItems = [
  { to: '/dashboard', Icon: LayoutGrid, label: 'Overview' },
  { to: '/log-food', Icon: Camera, label: 'Food log' },
  { to: '/food-products', Icon: BookOpen, label: 'Food library' },
  { to: '/alerts', Icon: Bell, label: 'Alerts' },
  { to: '/profile', Icon: UserRound, label: 'Profile' },
];

export default function Layout() {
  const { user } = useAuth();
  const reduced = useReducedMotion();
  const { pathname } = useLocation();
  const [toast, setToast] = useState('');
  useEffect(() => {
    let timer;
    function show(message) {
      setToast(message);
      clearTimeout(timer);
      timer = setTimeout(() => setToast(''), 4300);
    }
    const confirmation = e => show(e.detail);
    function receive(event) {
      if (event.data?.type !== 'meal-reminder') return;
      if (!document.hidden) show(event.data.message);
      window.dispatchEvent(new Event('nutriscan:reminder'));
      window.dispatchEvent(new Event('nutriscan:alerts-updated'));
    }
    window.addEventListener('nutriscan:toast', confirmation);
    navigator.serviceWorker?.addEventListener('message', receive);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('nutriscan:toast', confirmation);
      navigator.serviceWorker?.removeEventListener('message', receive);
    };
  }, []);
  const [unreadCount, setUnreadCount] = useState(0);
  const badgeKey = 'ns_alert_badges_' + user.user_id;
  const [showBadges, setShowBadges] = useState(() => {
    try { return localStorage.getItem(badgeKey) !== 'off'; } catch { return true; }
  });
  function toggleBadges() {
    try { localStorage.setItem(badgeKey, showBadges ? 'off' : 'on'); } catch { /* Session only. */ }
    setShowBadges(!showBadges);
  }
  const activeTab = Math.max(0, navItems.findIndex(item => pathname === item.to || pathname.startsWith(item.to + '/')));

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  useEffect(() => {
    if (!user.mealReminder) return;
    let delivered;
    let busy = false;
    let stopped = false;
    async function checkReminder() {
      const now = new Date();
      if (document.hidden || busy || timeKey(now) < user.mealReminder || delivered === dateKey(now)) return;
      busy = true;
      try {
        const { data } = await api.post('/alerts/reminder', { offset: now.getTimezoneOffset() });
        if (stopped || !data) return;
        delivered = dateKey(now);
        if (data.created) {
          window.dispatchEvent(new CustomEvent('nutriscan:toast', { detail: data.message || 'Time to log your meal!' }));
          window.dispatchEvent(new Event('nutriscan:reminder'));
          window.dispatchEvent(new Event('nutriscan:alerts-updated'));
        }
      } catch { /* Retry while the app is visible. */ }
      finally { busy = false; }
    }
    checkReminder();
    const interval = setInterval(checkReminder, 30000);
    document.addEventListener('visibilitychange', checkReminder);
    return () => {
      stopped = true;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', checkReminder);
    };
  }, [user.mealReminder, user.user_id]);

  useEffect(() => {
    if (!showBadges) {
      setUnreadCount(0);
      return;
    }
    let pending;
    function refreshAlerts() {
      if (document.hidden || pending) return;
      const controller = new AbortController();
      pending = controller;
      api.get('/alerts/meta/unread', { signal: controller.signal })
        .then(({ data }) => { if (!controller.signal.aborted) setUnreadCount(data.count ?? 0); })
        .catch(() => {})
        .finally(() => { if (pending === controller) pending = undefined; });
    }
    refreshAlerts();
    document.addEventListener('visibilitychange', refreshAlerts);
    window.addEventListener('nutriscan:alerts-updated', refreshAlerts);
    const interval = setInterval(refreshAlerts, 30000);
    return () => {
      pending?.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshAlerts);
      window.removeEventListener('nutriscan:alerts-updated', refreshAlerts);
    };
  }, [showBadges]);

  return (
    <div className="app-layout">
      {toast && <motion.div className="meal-toast" role="status" initial={reduced ? false : { opacity: 0, y: -32 }}
        animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 23 }}>
        <FoodSticker name="bowl" />{toast}
      </motion.div>}
      <a className="skip-content" href="#page-content">Skip to content</a>
      <aside className="desktop-sidebar" aria-label="Workspace">
        <Link className="brand-link sidebar-brand" to="/dashboard"><Brand /></Link>
        <span className="sidebar-label">YOUR NUTRITION SPACE</span>
        <nav className="sidebar-nav" aria-label="Desktop navigation">
          {navItems.map(({ to, Icon, label }) => <NavLink key={to} to={to}
            onPointerEnter={() => preloadRoute(to)} onFocus={() => preloadRoute(to)} onPointerDown={() => preloadRoute(to)}>
            {({ isActive }) => <>
            {isActive && <motion.span className="sidebar-active-indicator" layoutId="sidebar-selection" aria-hidden="true"
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 440, damping: 38 }} />}
            <Icon size={19} aria-hidden="true" /><span>{label}</span>
            {to === '/alerts' && unreadCount > 0 && <span className="nav-count" aria-label={`${unreadCount} unread`}>{unreadCount}</span>}
            </>}
          </NavLink>)}
        </nav>
        <div className="sidebar-note"><span className="sidebar-note-icon"><Leaf size={21} /></span>
          <h2>A little more mindful.</h2><p>One meal at a time. Keep your food story in one place.</p>
          {!/^\/log-food\/?$/i.test(pathname) && (
            <Link className="btn btn-primary" to="/log-food?scan=1"><Plus size={16} aria-hidden="true" />Log a meal</Link>
          )}
        </div>
        <Link className="sidebar-account" to="/profile"><ProfileAvatar user={user} className="account-avatar" fallback="N" />
          <span><strong>{user?.displayName || user?.name?.first || 'My account'}</strong><small>Personal workspace</small></span><ChevronRight size={15} aria-hidden="true" /></Link>
      </aside>
      <div className="main-content">
        <header className="workspace-header">
          <div className="app-bar">
            <Link className="brand-link" to="/dashboard"><Brand /></Link>
            <div className="workspace-actions">{user?.isGuest && <Link className="tag tag-green" to="/profile">Guest</Link>}<Link className="icon-button" to="/alerts" aria-label={unreadCount ? `Alerts, ${unreadCount} unread` : 'Alerts'}><Bell size={19} aria-hidden="true" />{unreadCount > 0 && <span className="cloud-unread" aria-hidden="true" />}</Link></div>
          </div>
        </header>
        <main id="page-content" tabIndex={-1} data-focus-target key={pathname} className="route-scene"><Suspense fallback={<RouteLoading />}><Outlet context={{ showBadges, toggleBadges }} /></Suspense></main>
      </div>
      <MobileNavigation items={navItems} activeTab={activeTab} unreadCount={unreadCount} reduced={reduced} />
    </div>
  );
}
