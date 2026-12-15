import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { useLocation, useInRouterContext } from 'react-router-dom';
import { Placeholder, Reveal } from './Skeleton';

export const SplashContext = createContext(null);

// Only initial render boundaries participate in the document's launch screen.
export function useBootWait(active, cancelLabel, onCancel) {
  const register = useContext(SplashContext);
  const cancel = useRef(onCancel);
  useLayoutEffect(() => { cancel.current = onCancel; });
  useLayoutEffect(() => {
    if (active && register) return register(cancelLabel && { label: cancelLabel, run: () => cancel.current?.() });
  }, [active, register, cancelLabel]);
  return Boolean(register);
}

export function LoadSlot({ pending, kind, children, cancelLabel, onCancel }) {
  const booting = useBootWait(pending, cancelLabel, onCancel);
  if (booting && pending) return null;
  return <>
    <Reveal pending={pending} kind={kind}>{children}</Reveal>
    {pending && cancelLabel && <button type="button" className="text-button" onClick={onCancel}>{cancelLabel}</button>}
  </>;
}

function RouteShape() {
  const { pathname, search } = useLocation();
  const route = pathname.split('/')[1];
  const kind = {
    dashboard: 'overview', alerts: 'alerts', profile: 'profile', 'food-products': 'food',
    'log-food': new URLSearchParams(search).has('scan') ? 'compact' : 'food'
  }[route] || 'compact';
  return <div className="page sky-tab"><Placeholder kind={kind} /></div>;
}

export default function RouteLoading({ kind, cancelLabel, onCancel }) {
  const booting = useBootWait(true, cancelLabel, onCancel);
  const routed = useInRouterContext();
  if (booting) return null;
  if (!kind && routed && !cancelLabel) return <RouteShape />;
  return <>
    <Placeholder kind={kind || (cancelLabel ? 'scan' : 'compact')} />
    {cancelLabel && <button type="button" className="text-button" onClick={onCancel}>{cancelLabel}</button>}
  </>;
}
