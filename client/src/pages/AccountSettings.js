import { useEffect, useState } from 'react';
import { Activity, Bell, ChevronRight, HeartPulse, LogOut, Shield, UserRound } from 'lucide-react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import DeleteAccountAction from '../components/DeleteAccountAction';
import { accountName, ProfileAvatar } from '../components/ProfileIdentity';
import { useAuth } from '../context/AuthContext';
import { useMotionPreference } from '../hooks/useReducedMotion';
import { preloadRoute } from '../utils/routeLoaders';
import api from '../utils/api';
import { motion } from 'motion/react';
import { BackHeader } from '../components/TabKit';
import ShinyText from '../components/ui/ShinyText';
import './Profile.css';
import './AccountSettings.css';

function PreferenceSwitch({ label, checked, disabled, onChange }) {
  const { reduced } = useMotionPreference();
  return <button className="account-setting-switch" type="button" role="switch"
    aria-checked={checked} aria-labelledby={label} disabled={disabled} onClick={onChange}>
    <motion.span initial={false} animate={{ x: checked ? 22 : 0 }}
      transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 27 }} />
  </button>;
}

function SettingLink({ to, Icon, title, state, shared = false }) {
  const { reduced } = useMotionPreference();
  const content = <><span className="account-setting-icon"><Icon size={19} aria-hidden="true" /></span><strong>{title}</strong><ChevronRight size={17} aria-hidden="true" /></>;
  return shared ? <Link className="account-setting" to={to} state={state} viewTransition={!reduced}
    onFocus={() => preloadRoute(to)} onPointerEnter={() => preloadRoute(to)}>{content}</Link>
    : <Link className="account-setting" to={to}>{content}</Link>;
}

export default function AccountSettings() {
  const { showBadges, toggleBadges } = useOutletContext();
  const { user, logout, setUser } = useAuth();
  const { reduced, preference, changePreference } = useMotionPreference();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const [savingMotion, setSavingMotion] = useState(false);
  const [motionError, setMotionError] = useState('');
  useEffect(() => { preloadRoute('/profile'); preloadRoute('/profile/edit'); }, []);

  async function saveMotion(next) {
    setSavingMotion(true);
    setMotionError('');
    changePreference(next);
    try {
      const { data } = await api.put('/users/me', { motionPreference: next });
      setUser(current => current?.user_id === data.user_id ? { ...current, motionPreference: data.motionPreference } : current);
    } catch {
      setMotionError('Motion preference changed on this device. Its account copy couldn’t be saved. Try again.');
    } finally { setSavingMotion(false); }
  }

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    const ended = await logout();
    if (!ended) {
      setSigningOut(false);
      setLogoutError(true);
      return;
    }
    navigate('/login', { replace: true });
  }

  return (
    <div className="page account-settings account-surface sky-tab sky-subpage">
      <BackHeader title="Account Settings" back="/profile" backLabel="Back to Profile" />
      <section className="account-identity account-identity-compact" aria-label="Your account">
        <ProfileAvatar user={user} shared />
        <div><h2><ShinyText>{accountName(user)}</ShinyText></h2>{user?.email && <p>{user.email}</p>}</div>
      </section>

      <section className="account-settings-group" aria-labelledby="settings-profile">
        <h2 id="settings-profile"><ShinyText>Profile &amp; nutrition</ShinyText></h2>
        <div className="account-settings-list">
          <SettingLink Icon={UserRound} title="Personal information" to="/profile/edit" state={{ from: 'settings' }} shared />
          <SettingLink Icon={HeartPulse} title="Health details" to="/profile/health" state={{ from: 'settings' }} shared />
          <SettingLink Icon={Activity} title="Nutrition overview" to="/dashboard" />
          <SettingLink Icon={Bell} title="Nutrition alerts" to="/alerts" />
        </div>
      </section>

      <section className="account-settings-group" aria-labelledby="settings-preferences">
        <h2 id="settings-preferences"><ShinyText>Preferences</ShinyText></h2>
        <div className="account-settings-list">
          <div className="account-setting account-setting-motion">
            <span className="account-setting-icon"><Bell size={19} aria-hidden="true" /></span>
            <div><strong id="badges-label">Unread alert badges</strong><small>Show counts on this device</small></div>
            <PreferenceSwitch label="badges-label" checked={showBadges} onChange={toggleBadges} />
          </div>
          <div className="account-setting account-setting-motion">
            <span className="account-setting-icon"><Activity size={19} aria-hidden="true" /></span>
            <div><strong id="motion-switch-label">Reduce motion</strong>
              {preference === 'system' ? <small>Following your device setting</small>
                : <button className="text-button account-setting-reset" type="button" disabled={savingMotion} onClick={() => saveMotion('system')}>Follow device setting</button>}
            </div>
            <PreferenceSwitch label="motion-switch-label" checked={reduced} disabled={savingMotion}
              onChange={() => saveMotion(reduced ? 'full' : 'reduced')} />
          </div>
        </div>
      </section>

      {motionError && <p className="alert-box alert-error" role="alert">{motionError}</p>}

      <section className="account-settings-group" aria-labelledby="settings-account">
        <h2 id="settings-account"><ShinyText>Privacy &amp; account</ShinyText></h2>
        <div className="account-settings-list">
          <a href="/privacy" className="account-setting"><span className="account-setting-icon"><Shield size={19} aria-hidden="true" /></span>
            <strong>Privacy policy</strong><ChevronRight size={17} aria-hidden="true" /></a>
          <DeleteAccountAction />
        </div>
      </section>

    {logoutError && <p className="alert-box alert-error" role="alert">Couldn’t confirm sign-out. Check your connection and try again.</p>}
      <button className="btn account-setting-logout" type="button" disabled={signingOut} aria-busy={signingOut} onClick={signOut}>
        <LogOut size={19} aria-hidden="true" />{signingOut ? 'Logging out…' : 'Log out'}
      </button>
    </div>
  );
}
