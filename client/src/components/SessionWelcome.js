import { useCallback, useLayoutEffect, useState } from 'react';
import useReducedMotion from '../hooks/useReducedMotion';
import { SplashContext } from './RouteLoading';
import LogoWelcome from './LogoWelcome';

export default function SessionWelcome({ children }) {
  const reduced = useReducedMotion();
  const [tickets, setTickets] = useState([]);
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const busy = tickets.length > 0;
  const register = useCallback(action => {
    const ticket = { action };
    setTickets(current => [...current, ticket]);
    return () => setTickets(current => current.filter(entry => entry !== ticket));
  }, []);

  useLayoutEffect(() => {
    if (busy) {
      setLeaving(false);
      setVisible(true);
      return;
    }
    if (!visible) return;
    // Allow redirects and Suspense handoffs to commit before revealing the page.
    let timer;
    const frame = requestAnimationFrame(() => {
      if (reduced) setVisible(false);
      else {
        setLeaving(true);
        timer = setTimeout(() => setVisible(false), 220);
      }
    });
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [busy, visible, reduced]);

  const blocking = visible && !leaving;
  const action = tickets.find(entry => entry.action)?.action;
  return <SplashContext.Provider value={register}>
    <div className="session-pages" inert={blocking ? '' : undefined} aria-hidden={blocking || undefined}>{children}</div>
    {visible && <LogoWelcome leaving={leaving} action={action} />}
  </SplashContext.Provider>;
}
