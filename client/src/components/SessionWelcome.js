import { useCallback, useState } from 'react';
import useReducedMotion from '../hooks/useReducedMotion';
import LogoWelcome from './LogoWelcome';

export default function SessionWelcome({ children, skip = false }) {
  const reduced = useReducedMotion();
  // A new document gets one welcome. Backgrounding and history restores keep it finished.
  const [opening, setOpening] = useState(() => !skip && !reduced);
  const finishOpening = useCallback(() => setOpening(false), []);
  return <>
    <div className="session-pages" inert={opening ? '' : undefined} aria-hidden={opening || undefined}>{children}</div>
    {opening && <LogoWelcome onComplete={finishOpening} />}
  </>;
}
