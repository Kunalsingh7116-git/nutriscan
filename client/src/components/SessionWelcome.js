import { useCallback, useLayoutEffect, useState } from 'react';
import useReducedMotion from '../hooks/useReducedMotion';
import { SplashContext } from './RouteLoading';
import LogoWelcome from './LogoWelcome';

// The Android wrapper reports a real Activity stop/start and excludes photo
// pickers. Older wrappers and browsers use a hidden-to-visible transition.
function watchResume(onResume) {
  if (navigator.userAgent.includes('NutriScanLifecycle')) {
    window.addEventListener('nutriscan:resume', onResume);
    return () => window.removeEventListener('nutriscan:resume', onResume);
  }

  let closed = false;
  let backgrounded = document.hidden;
  const state = active => {
    if (closed) return;
    if (!active) backgrounded = true;
    else if (backgrounded) {
      backgrounded = false;
      onResume();
    }
  };
  const visibility = () => state(!document.hidden);
  document.addEventListener('visibilitychange', visibility);

  const cap = window.Capacitor;
  const app = cap?.isNativePlatform?.() && cap.Plugins?.App;
  let subscription;
  if (app?.addListener) {
    try {
      Promise.resolve(app.addListener('appStateChange', ({ isActive }) => state(isActive)))
        .then(handle => {
          if (!handle?.remove) return;
          if (closed) return handle.remove();
          subscription = handle;
          // Use a single event source so a resume only plays once.
          document.removeEventListener('visibilitychange', visibility);
        }).catch(() => {}); // Keep the document fallback on older hosts.
    } catch { /* Native App plugin unavailable. */ }
  }
  return () => {
    closed = true;
    document.removeEventListener('visibilitychange', visibility);
    subscription?.remove();
  };
}

export default function SessionWelcome({ children }) {
  const reduced = useReducedMotion();
  const [tickets, setTickets] = useState([]);
  // A fresh document (including a reload) always starts in boot. Only an
  // actual foreground event can open another splash after this phase ends.
  const [phase, setPhase] = useState('boot');
  const hasAppBooted = phase !== 'boot';
  const busy = tickets.length > 0;
  const register = useCallback(action => {
    const ticket = { action };
    setTickets(current => [...current, ticket]);
    return () => setTickets(current => current.filter(entry => entry !== ticket));
  }, []);

  useLayoutEffect(() => {
    if (!hasAppBooted) return;
    document.documentElement.classList.add('app-booted');
    const stop = watchResume(() => setPhase('resume'));
    return () => {
      stop();
      document.documentElement.classList.remove('app-booted');
    };
  }, [hasAppBooted]);

  useLayoutEffect(() => {
    if (phase === 'ready') return;
    const reveal = () => setPhase(reduced ? 'ready' : 'leaving');
    if (phase === 'boot') {
      if (busy) return;
      // Let auth redirects and lazy route handoffs register before first paint.
      const frame = requestAnimationFrame(reveal);
      return () => cancelAnimationFrame(frame);
    }
    // A resume is brief and independent of any in-flight request.
    const timer = phase === 'resume'
      ? setTimeout(reveal, reduced ? 350 : 850)
      : setTimeout(() => setPhase('ready'), 220);
    return () => clearTimeout(timer);
  }, [phase, busy, reduced]);

  const blocking = (!hasAppBooted && busy) || phase === 'resume';
  const action = tickets.find(entry => entry.action)?.action;
  return <SplashContext.Provider value={hasAppBooted ? null : register}>
    <div className="session-pages" inert={blocking ? '' : undefined} aria-hidden={blocking || undefined}>{children}</div>
    {phase !== 'ready' && <LogoWelcome leaving={phase === 'leaving'} action={action} />}
  </SplashContext.Provider>;
}
