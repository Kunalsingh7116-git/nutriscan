import { useSplash } from '../components/RouteLoading';
import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import AuthExperience from '../components/AuthExperience';
import GoogleSignIn from '../components/GoogleSignIn';
import SmoothButton from '../components/ui/SmoothButton';

export default function Register() {
  const { login, user } = useAuth();
  const upgrade = user?.isGuest === true;
  const [form, setForm] = useState(() => ({
    first_name: upgrade ? user.name?.first ?? '' : '', last_name: upgrade ? user.name?.last ?? '' : '',
    email: '', password: '', phone_number: '', date_of_birth: '',
  }));
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [emailUnavailable, setEmailUnavailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  function clearFeedback(event) {
    if (event.target.closest('input,button,a')) {
      setError('');
      setEmailUnavailable(false);
    }
  }
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  useSplash(loading && codeSent);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (googlePending || loading) return;
    setError(''); setEmailUnavailable(false); setLoading(true);
    try {
      if (!codeSent) {
        await api.post('/auth/register/code', { email: form.email });
        setShowPassword(false);
        setCodeSent(true);
        return;
      }
      const r = await api.post('/auth/register', { ...form, code, ...(upgrade ? { upgrade: true } : {}) });
      login(r.data.user);
    } catch (err) {
      const unavailable = !codeSent && err.response?.status === 503;
      setEmailUnavailable(unavailable);
      setError(unavailable ? 'We couldn’t send a verification code. Try again later or continue with Google.'
        : err.response?.data?.message || 'Couldn’t continue registration. Check your connection and try again.');
    } finally { setLoading(false); }
  };

  const f = (field, val) => setForm(p => ({ ...p, [field]: val }));

  return (
    <AuthExperience title={codeSent ? 'Check your email' : 'Create your account'}
      action={<Link className="cloud-back" to={upgrade ? '/profile' : '/login'}>Back</Link>}>
      <div className="auth-card" onClickCapture={clearFeedback} onInputCapture={clearFeedback}>
        {error && <div className="alert-box alert-error" role="alert">{error}
          {emailUnavailable && <> <a href="/about#contact">Contact support</a> if the problem continues.</>}
        </div>}
        <form onSubmit={handleSubmit}>
          {!codeSent ? <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="register-first">First name</label>
              <input id="register-first" autoComplete="given-name" className="form-input" value={form.first_name} onChange={e => f('first_name', e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="register-last">Last name</label>
              <input id="register-last" autoComplete="family-name" className="form-input" value={form.last_name} onChange={e => f('last_name', e.target.value)} required />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="register-email">Email</label>
            <input id="register-email" autoComplete="email" className="form-input" type="email" value={form.email} onChange={e => f('email', e.target.value)} placeholder="you@example.com" required />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="register-password">Password</label>
            <div className="login-password-field">
              <input id="register-password" autoComplete="new-password" className="form-input" type={showPassword ? 'text' : 'password'} value={form.password} onChange={e => f('password', e.target.value)} required minLength={12} />
              <button type="button" className="login-password-toggle" aria-controls="register-password"
                aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
              </button>
            </div>
            <p className="auth-field-help">Use at least 12 characters.</p>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="register-phone">Phone number (optional)</label>
            <input id="register-phone" autoComplete="tel" type="tel" className="form-input" value={form.phone_number} onChange={e => f('phone_number', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="register-dob">Date of birth</label>
            <input id="register-dob" autoComplete="bday" className="form-input" type="date" value={form.date_of_birth} onChange={e => f('date_of_birth', e.target.value)} required />
          </div>
          </> : <div className="form-group">
            <p>If the address is eligible, a code will arrive at {form.email}.</p>
            <label className="form-label" htmlFor="register-code">Verification code</label>
            <input id="register-code" className="form-input" autoComplete="one-time-code" inputMode="numeric"
              pattern="[0-9]{8}" maxLength={8} required value={code} onChange={e => setCode(e.target.value)} />
            <button type="button" className="btn btn-outline" disabled={loading}
              onClick={() => { setCodeSent(false); setCode(''); setError(''); }}>Change email or request a new code</button>
          </div>}
          <SmoothButton type="submit" disabled={googlePending} loading={loading} className="btn btn-primary auth-submit">
            {codeSent ? 'Create account' : 'Send verification code'}
          </SmoothButton>
        </form>
        <GoogleSignIn disabled={loading} upgrade={upgrade} onPendingChange={setGooglePending} />
        <p style={{ textAlign: 'center', marginTop: 20, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          {upgrade ? <Link to="/profile">Back to your guest profile</Link> : <>Have an account? <Link to="/login" style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 700 }}>Sign In</Link></>}
        </p>
      </div>
    </AuthExperience>
  );
}
