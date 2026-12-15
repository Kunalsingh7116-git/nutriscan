import { useEffect, useState } from 'react';
import { Activity, Bell, ChevronRight, HeartPulse, LogOut, Shield, UserRound } from 'lucide-react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import DeleteAccountAction from '../components/DeleteAccountAction';
import { accountName, ProfileAvatar } from '../components/ProfileIdentity';
import { useAuth } from '../context/AuthContext';
import { preloadRoute } from '../utils/routeLoaders';
import { motion } from 'motion/react';
import { BackHeader } from '../components/TabKit';
import ShinyText from '../components/ui/ShinyText';
import './Profile.css';
import './AccountSettings.css';

function PreferenceSwitch({ label, checked, onChange }) {
  return <button className="account-setting-switch" type="button" role="switch"
    aria-checked={checked} aria-labelledby={label} onClick={onChange}>
    <motion.span initial={false} animate={{ x: checked ? 22 : 0 }}
      transition={{ type: 'spring', stiffness: 480, damping: 27 }} />
  </button>;
}

function SettingLink({ to, Icon, title, state, shared = false }) {
  const content = <><span className="account-setting-icon"><Icon size={19} aria-hidden="true" /></span><strong>{title}</strong><ChevronRight size={17} aria-hidden="true" /></>;
  return shared ? <Link className="account-setting" to={to} state={state} viewTransition
    onFocus={() => preloadRoute(to)} onPointerEnter={() => preloadRoute(to)}>{content}</Link>
    : <Link className="account-setting" to={to}>{content}</Link>;
}

export default function AccountSettings() {
  const { showBadges, toggleBadges } = useOutletContext();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  useEffect(() => { preloadRoute('/profile'); preloadRoute('/profile/edit'); }, []);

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
          <div className="account-setting account-setting-preference">
            <span className="account-setting-icon"><Bell size={19} aria-hidden="true" /></span>
            <div><strong id="badges-label">Unread alert badges</strong><small>Show counts on this device</small></div>
            <PreferenceSwitch label="badges-label" checked={showBadges} onChange={toggleBadges} />
          </div>
        </div>
      </section>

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
