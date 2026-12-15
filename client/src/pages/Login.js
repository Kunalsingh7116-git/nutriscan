import { useSplash } from '../components/RouteLoading';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Eye, EyeOff } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import AuthExperience from '../components/AuthExperience';
import Welcome from '../components/Welcome';
import GoogleSignIn from '../components/GoogleSignIn';
import SmoothButton from '../components/ui/SmoothButton';
import { useMotionPreference } from '../hooks/useReducedMotion';
import { LoginScrollControls } from '../components/LoginControls';
import './Login.css';

function fieldError(input) {
  if (input.id === 'login-email') {
    if (!input.value.trim()) return 'Enter your email address.';
    if (input.validity.typeMismatch || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim()) || input.value.length > 254) {
      return 'Enter a valid email address.';
    }
  }
  if (input.id === 'login-password') {
    if (!input.value) return 'Enter your password.';
    if (input.minLength > 0 && input.value.trim().length < input.minLength) return 'Use at least 12 characters.';
  }
  if (input.id === 'reset-code' && !/^\d{8}$/.test(input.value)) return 'Enter the 8-digit verification code.';
  return '';
}

function requestError(error, action) {
  const status = error.response?.status;
  if (status === 429) return 'Too many attempts. Wait a little, then try again.';
  if (!status) return 'Couldn’t connect to NutriScan. Check your connection and try again.';
  if (action === 'login' && [400, 401].includes(status)) return 'That email address or password is incorrect. Try again.';
  if (action === 'recovery-code' && status === 503 && !error.response.data?.message) {
    return 'We couldn’t send a recovery code. Please try again later.';
  }
  return error.response.data?.message || 'Something went wrong. Try again.';
}

export default function Login({ welcome = false }) {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [dismissed, setDismissed] = useState(false);
  function clearFeedback(event) {
    if (!event.target.closest('input,button,a')) return;
    setDismissed(true);
    setError('');
    setEmailUnavailable(false);
  }
  const [pending, setPending] = useState('');
  const [googlePending, setGooglePending] = useState(false);
  const [success, setSuccess] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [guestName, setGuestName] = useState(null);
  const nameInput = useRef(null);
  const namingGuest = guestName !== null;
  const { login } = useAuth();
  const { reduced, preference } = useMotionPreference();
  const [systemReduced, setSystemReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const reducedMotion = reduced || systemReduced;
  const navigate = useNavigate();
  const { state } = useLocation();
  const [resetStep, setResetStep] = useState(0);
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState('');
  const [emailUnavailable, setEmailUnavailable] = useState(false);
  const title = useRef(null);
  const page = useRef(null);
  const request = useRef(null);
  const shouldFocusTitle = useRef(false);
  const busy = Boolean(pending || success || googlePending);
  useSplash(pending === 'guest' || pending === 'login' || Boolean(success));

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setSystemReduced(query.matches);
    query.addEventListener('change', update);
    update();
    return () => query.removeEventListener('change', update);
  }, []);
  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => {
      login(success.user);
    }, 360);
    return () => clearTimeout(timer);
  }, [login, success]);

  const onGoogleSuccess = useCallback(data => {
    setError('');
    setSuccess(data);
  }, []);

  const changeStep = step => {
    shouldFocusTitle.current = true;
    setResetStep(step);
    setCode('');
    setError('');
    setEmailUnavailable(false);
    setNotice('');
    setFieldErrors({});
    setShowPassword(false);
    setForm(previous => ({ ...previous, password: '' }));
  };

  useLayoutEffect(() => {
    if (shouldFocusTitle.current) title.current?.focus({ preventScroll: true });
    shouldFocusTitle.current = false;
  }, [resetStep, namingGuest]);

  useLayoutEffect(() => {
    if (!namingGuest) return;
    const focus = () => nameInput.current?.focus({ preventScroll: true });
    focus();
    // A guest lookup may have held the form inert until this commit.
    if (nameInput.current?.closest('[inert]')) {
      const frame = requestAnimationFrame(focus);
      return () => cancelAnimationFrame(frame);
    }
  }, [namingGuest]);

  async function run(action) {
    if (busy || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const options = { signal: controller.signal };
    setError(''); setEmailUnavailable(false); setNotice(''); setPending(action);
    if (action === 'guest') setFieldErrors({});
    try {
      if (action === 'recovery-code') {
        await api.post('/auth/password-reset/code', { email: form.email }, options);
        changeStep(2);
        setNotice(`If this email has a password account, a code will arrive shortly. It expires in 15 minutes.`);
      } else if (action === 'recovery-password') {
        await api.post('/auth/password-reset', { ...form, code }, options);
        changeStep(0);
        setNotice('Your password was changed. Sign in with your new password.');
      } else {
        const endpoint = action === 'guest' ? '/auth/guest' : '/auth/login';
        const body = action === 'guest' ? (namingGuest ? { name: guestName.trim(), motionPreference: preference } : null) : form;
        const { data } = await api.post(endpoint, body, options);
        if (action === 'guest' && data.needsName) setGuestName('');
        else setSuccess(data);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setEmailUnavailable(action === 'recovery-code' &&
        (err.response?.status === 503 || err.response?.data?.code === 'ACCOUNT_EMAIL_UNAVAILABLE'));
      setError(requestError(err, action));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending('');
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (busy || request.current) return;
    const inputs = Array.from(event.currentTarget.querySelectorAll('input'));
    const invalid = inputs.map(input => [input, fieldError(input)]).filter(([, message]) => message);
    setFieldErrors(Object.fromEntries(invalid.map(([input, message]) => [input.id, message])));
    if (invalid.length) {
      setError('');
      invalid[0][0].focus();
      return;
    }
    run(['login', 'recovery-code', 'recovery-password'][resetStep]);
  }

  function edit(event, setValue) {
    const input = event.currentTarget;
    setValue(input.value);
    if (fieldErrors[input.id] && !fieldError(input)) {
      setFieldErrors(previous => ({ ...previous, [input.id]: undefined }));
    }
  }

  function validation(id, help) {
    return {
      'aria-invalid': fieldErrors[id] ? true : undefined,
      'aria-describedby': [fieldErrors[id] && `${id}-error`, help].filter(Boolean).join(' ') || undefined,
    };
  }

  function message(id) {
    return fieldErrors[id] && <p id={`${id}-error`} className="login-field-error" role="alert">{fieldErrors[id]}</p>;
  }

  if (welcome && !namingGuest) {
    return <Welcome onGuest={() => run('guest')} busy={busy} error={error} ready={Boolean(success)} />;
  }

  const formPending = pending && pending !== 'guest';

  return (
    <div ref={page} className="login-experience" onClickCapture={clearFeedback} onInputCapture={clearFeedback}>
      <AuthExperience headingRef={title}
        title={namingGuest ? 'What should we call you?' : resetStep === 2 ? 'Enter your recovery code' : resetStep === 1 ? 'Reset your password' : 'Welcome back'}
        action={(resetStep > 0 || namingGuest) && <button type="button" className="cloud-back" aria-label="Back to sign-in" disabled={busy}
          onClick={() => {
            if (welcome) navigate('/login', { replace: true });
            setGuestName(null);
            changeStep(0);
          }}>
          <ArrowLeft size={16} aria-hidden="true" />Back
        </button>}>
        <div className="auth-card">
          <div className="auth-logo">
            <p>{namingGuest ? 'Keep your browser’s site cookies to return to this guest profile.' : resetStep === 2 ? 'Check your inbox and spam folder for the 8-digit code.'
              : resetStep === 1 ? 'Enter the email you use for NutriScan.' : 'Log meals and track your nutrition with an account or as a guest.'}</p>
          </div>
          {error && <div className="alert-box alert-error" role="alert">{error}
            {emailUnavailable && <> <a href="/about#contact">Contact support</a></>}
          </div>}
          {notice && <p className="alert-box alert-success" role="status">{notice}</p>}
          {success && <p className="alert-box alert-success login-success" role="status"><Check size={18} aria-hidden="true" />
            {success.user.isGuest ? 'Guest session ready.' : 'Signed in successfully.'}</p>}
          {!resetStep && !notice && state?.accountDeleted && <p className="alert-box alert-success" role="status">Your NutriScan account was deleted.</p>}
          {!resetStep && !notice && !dismissed && state?.logoutFailed && <p className="alert-box alert-error" role="alert">Signed out on this device. The server could not end this session.</p>}
          {namingGuest ? <form onSubmit={event => {
            event.preventDefault();
            if (!guestName.trim()) {
              setError('Enter your name to continue.');
              nameInput.current?.focus();
              return;
            }
            run('guest');
          }}>
            <div className="form-group">
              <label className="form-label" htmlFor="guest-name">Display name</label>
              <input ref={nameInput} id="guest-name" className="form-input" autoComplete="nickname"
                value={guestName} maxLength={80} required readOnly={busy} onChange={event => { setGuestName(event.target.value); setError(''); }} />
            </div>
            <SmoothButton type="submit" className="btn btn-primary auth-submit" loading={pending === 'guest'}
              disabled={busy} reduceMotion={reducedMotion}>Continue as Guest</SmoothButton>
          </form> : <form noValidate onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="login-email">Email</label>
              <input id="login-email" autoComplete="email" className="form-input" type="email" value={form.email}
                onChange={e => {
                  if (resetStep === 1) { setError(''); setEmailUnavailable(false); }
                  edit(e, email => setForm(previous => ({ ...previous, email })));
                }}
                readOnly={busy || resetStep === 2} placeholder="you@example.com" required {...validation('login-email')} />
              {message('login-email')}
            </div>
            {resetStep === 2 && <div className="form-group">
              <label className="form-label" htmlFor="reset-code">Verification code</label>
              <input id="reset-code" autoComplete="one-time-code" inputMode="numeric" className="form-input"
                pattern="[0-9]{8}" maxLength={8} value={code} onChange={e => edit(e, setCode)}
                readOnly={busy} required {...validation('reset-code')} />
              {message('reset-code')}
            </div>}
            {resetStep !== 1 && <div className="form-group">
              <label className="form-label" htmlFor="login-password">{resetStep ? 'New password' : 'Password'}</label>
              <div className="login-password-field">
                <input id="login-password" autoComplete={resetStep ? 'new-password' : 'current-password'} className="form-input"
                  type={showPassword ? 'text' : 'password'} value={form.password}
                  onChange={e => edit(e, password => setForm(previous => ({ ...previous, password })))}
                  minLength={resetStep ? 12 : undefined} readOnly={busy} required
                  {...validation('login-password', resetStep ? 'reset-password-help' : undefined)} />
                <button type="button" className="login-password-toggle" aria-controls="login-password"
                  aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
                </button>
              </div>
              {message('login-password')}
              {resetStep === 2 ? <p id="reset-password-help" className="auth-field-help">Use at least 12 characters.</p>
                : <button type="button" className="btn auth-flow-link auth-forgot" disabled={busy} onClick={() => changeStep(1)}>Forgot password?</button>}
            </div>}
            <SmoothButton type="submit" loading={Boolean(formPending)} disabled={busy} reduceMotion={reducedMotion} className="btn btn-primary auth-submit">
              {['Sign In', 'Send recovery code', 'Change password'][resetStep]}
            </SmoothButton>
            {resetStep === 2 && <button type="button" className="btn auth-flow-link" disabled={busy} onClick={() => changeStep(1)}>
              Change email or request a new code
            </button>}
          </form>}
          {!namingGuest && resetStep === 0 && <>
            <div className="login-divider">or</div>
            <SmoothButton type="button" className="btn btn-outline login-guest-button" loading={pending === 'guest'}
              disabled={busy} reduceMotion={reducedMotion}
              onClick={() => run('guest')}>Continue as Guest</SmoothButton>
            <GoogleSignIn disabled={Boolean(pending || success)} onAuthenticated={onGoogleSuccess}
              onPendingChange={setGooglePending} />
            <p className="auth-register-prompt">
              No account? {busy ? 'Register' : <Link to="/register">Register</Link>}
            </p></>}
        </div>
      </AuthExperience>
      <LoginScrollControls page={page} title={title} reducedMotion={reducedMotion} />
    </div>
  );
}
