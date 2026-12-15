import { Skeleton } from './Skeleton';
import { useBootWait } from './RouteLoading';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { forgetFlow, googleHost, openGoogle, pendingAppState, readClaim } from '../utils/googleFlow';
import googleLogo from '../assets/google-logo.svg';

export default function GoogleSignIn({ disabled, onAuthenticated, onPendingChange, upgrade }) {
  const { login } = useAuth();
  const { pathname } = useLocation();
  const callback = pathname === '/auth/google';
  const host = googleHost();
  const external = host !== 'web';
  const unsupported = host === 'embedded' || (host === 'capacitor' && !window.Capacitor.Plugins?.Browser?.open)
    || (host === 'cordova' && !window.cordova.InAppBrowser?.open);
  const [available, setAvailable] = useState(null);
  const [starting, setStarting] = useState(false);
  const [claim, setClaim] = useState(() => external ? pendingAppState() : callback && readClaim());
  const [error, setError] = useState(() => callback && !claim ? 'This sign-in has expired. Please try again.' : '');
  const [notice, setNotice] = useState(() => !external && !callback && Boolean(readClaim()));
  const request = useRef(null);
  const container = useRef(null);
  const pending = Boolean(claim || starting);
  function cancelGoogle() {
    forgetFlow(true);
    setClaim(null);
    setNotice(true);
  }
  const canCancel = external && Boolean(claim);
  const booting = useBootWait(pending, canCancel ? 'Cancel Google sign-in' : undefined, cancelGoogle);

  useEffect(() => {
    onPendingChange?.(pending);
    return () => onPendingChange?.(false);
  }, [onPendingChange, pending]);

  useEffect(() => {
    if (!external && !callback) forgetFlow(false); // Back from the account chooser.
    const controller = new AbortController();
    api.get('/auth/google/config', { signal: controller.signal })
      .then(({ data }) => setAvailable(data.origin === window.location.origin))
      .catch(() => { if (!controller.signal.aborted) setAvailable(false); });
    return () => { controller.abort(); request.current?.abort(); };
  }, [external, callback]);

  useEffect(() => {
    if (!error && !notice) return;
    const form = container.current?.closest('.auth-card') || container.current;
    function clear(event) {
      if (event.target.closest('button,input,a,select,textarea')) {
        setError('');
        setNotice(false);
      }
    }
    form.addEventListener('click', clear, true);
    form.addEventListener('input', clear, true);
    return () => {
      form.removeEventListener('click', clear, true);
      form.removeEventListener('input', clear, true);
    };
  }, [error, notice]);

  useEffect(() => {
    if (!claim) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer;
    let checking = false;
    let failures = 0;
    function schedule(delay) {
      clearTimeout(timer);
      timer = setTimeout(finish, delay);
    }
    async function finish() {
      if (checking || signal.aborted || document.hidden) return;
      checking = true;
      try {
        const body = external ? { externalState: claim } : { claim };
        const { status, data } = await api.post('/auth/google/claim', body, { signal });
        if (signal.aborted) return;
        failures = 0;
        if (status === 202) {
          schedule(3000);
          return;
        }
        if (!data?.user) throw new Error('Missing user');
        forgetFlow(external);
        if (host === 'capacitor') window.Capacitor.Plugins.Browser.close?.().catch(() => {});
        if (onAuthenticated) onAuthenticated(data);
        else login(data.user);
      } catch (err) {
        if (signal.aborted) return;
        if ((!err.response || err.response.status >= 500) && ++failures <= 2) {
          schedule(1500 * failures);
          return;
        }
        forgetFlow(external);
        setClaim(null);
        if (err.response?.data?.code === 'GOOGLE_DECLINED') setNotice(true);
        else setError(err.response?.data?.message || 'Couldn’t finish Google sign-in. Try again.');
      } finally {
        checking = false;
      }
    }
    // A focus change only wakes verification. It never decides the result.
    const resume = () => { if (!document.hidden && !checking) schedule(50); };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    schedule(100);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
    };
  }, [claim, external, host, login, onAuthenticated]);

  async function start() {
    if (request.current || pending || disabled || !available || unsupported) return;
    const controller = new AbortController();
    request.current = controller;
    setStarting(true);
    setError('');
    setNotice(false);
    try {
      const body = { external, ...(upgrade ? { upgrade: true } : {}) };
      const { data } = await api.post('/auth/google/start', body, { signal: controller.signal });
      if (controller.signal.aborted) return;
      await openGoogle(host, data);
      if (external && !controller.signal.aborted) {
        setClaim(data.state);
        setStarting(false);
      }
      // Web stays disabled until navigation. The callback mounts a fresh component.
    } catch (err) {
      if (controller.signal.aborted) return;
      forgetFlow(external);
      setStarting(false);
      setError(err.response?.data?.message || 'Couldn’t open Google. Check your browser and try again.');
    } finally {
      request.current = null;
    }
  }

  return (
    <div className="google-sign-in" ref={container}>
      {error && <p className="alert-box alert-error" role="alert">{error}</p>}
      {notice && <p role="status">Google sign-in paused. You can try again anytime.{' '}
        <button type="button" className="google-dismiss" onClick={() => setNotice(false)}>Dismiss</button>
      </p>}
      <button type="button" className="btn btn-outline" disabled={disabled || !available || pending || unsupported}
        aria-busy={pending} aria-live="polite" onClick={start}>
        {pending && !booting && <Skeleton className="ns-inline" />}
        {pending ? (claim && !external ? 'Verifying Google sign-in…' : 'Connecting to Google…')
          : <><img src={googleLogo} alt="" width="18" height="18" /> Continue with Google</>}
      </button>

      {canCancel && !booting && <button className="google-dismiss" type="button" onClick={cancelGoogle}>Cancel Google sign-in</button>}
      {unsupported ? <p>Open NutriScan in Safari or Chrome to sign in with Google.</p>
        : available === false && !pending && <p>Google sign-in is unavailable on this server address.</p>}
    </div>
  );
}
