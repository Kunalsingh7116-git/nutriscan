import { createContext, useContext, useLayoutEffect, useRef } from 'react';

export const SplashContext = createContext(null);

// Each boundary owns one ticket. Releasing a route import cannot dismiss the
// splash while the mounted page is still waiting on its initial data.
export function useSplash(active, cancelLabel, onCancel) {
  const register = useContext(SplashContext);
  const cancel = useRef(onCancel);
  useLayoutEffect(() => { cancel.current = onCancel; });
  useLayoutEffect(() => {
    if (active && register) return register(cancelLabel && { label: cancelLabel, run: () => cancel.current?.() });
  }, [active, register, cancelLabel]);
}

export default function RouteLoading(props) {
  useSplash(true, props.cancelLabel, props.onCancel);
  return null;
}
