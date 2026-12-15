import { createContext, useContext, useLayoutEffect, useRef } from 'react';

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

export default function RouteLoading({ cancelLabel, onCancel }) {
  const booting = useBootWait(true, cancelLabel, onCancel);
  if (booting) return null;
  return <div className="loading">
    <span role="status"><span className="spinner" aria-hidden="true" />Loading...</span>
    {cancelLabel && <button type="button" className="text-button" onClick={onCancel}>{cancelLabel}</button>}
  </div>;
}
