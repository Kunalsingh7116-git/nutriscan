import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { BackHeader, spring } from '../components/TabKit';
import ActionDialog from '../components/ActionDialog';
import useReducedMotion from '../hooks/useReducedMotion';
import { Check, HeartPulse, ChevronRight } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AvatarEditor, { Portrait } from '../components/AvatarEditor';
import { accountName } from '../components/ProfileIdentity';
import DeleteAccountAction from '../components/DeleteAccountAction';
import api from '../utils/api';
import { prepareAvatar } from '../utils/privatePhotos';
import { preloadRoute } from '../utils/routeLoaders';
import './Profile.css';

const profilePath = '/profile';

export default function EditProfile() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const { state: routeState } = useLocation();
  const [personal, setPersonal] = useState({});
  const [leaving, setLeaving] = useState(false);
  const reduced = useReducedMotion();
  const [saving, setSaving] = useState(false);
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [error, setError] = useState('');
  const savingNow = useRef(false);
  useEffect(() => { preloadRoute(profilePath); preloadRoute('/profile/health'); preloadRoute('/profile/account'); }, []);
  const account = {
    first_name: user?.name?.first ?? '',
    last_name: user?.name?.last ?? '',
    phone_number: user?.phone_number?.[0] ?? '',
    displayName: user?.isGuest ? user.displayName || user.name?.first : accountName(user),
    avatar: user?.avatar,
    ...personal,
  };

  const preview = { ...user, avatar: account.avatar, displayName: account.displayName,
    name: { first: account.first_name, last: account.last_name } };

  async function save(event) {
    event.preventDefault();
    if (savingNow.current) return;
    savingNow.current = true;
    setSaving(true);
    setError('');
    try {
      if (Object.keys(personal).length) {
        const updates = { ...personal };
        if (Object.hasOwn(updates, 'avatar')) updates.avatar = await prepareAvatar(updates.avatar);
        if (!user?.name?.last && !updates.last_name?.trim()) delete updates.last_name;
        const { data } = await api.put('/users/me', updates);
        setUser(previous => ({ ...previous, ...data }));
      }
      navigate(profilePath, { replace: true, state: { profileSaved: true } });
    } catch (failure) {
      const message = failure.response?.data?.message || 'Couldn’t save your profile. Try again.';
      setError(message);
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
  }

  const back = routeState?.from === 'settings' ? '/profile/account' : profilePath;
  return (
    <div className="page profile-edit-page account-surface sky-tab sky-subpage">
      <BackHeader title="Edit profile" back={back} backLabel={back === profilePath ? 'Back to Profile' : 'Back to Account Settings'}>
        <div className="profile-edit-image">
          <Portrait user={preview} disabled={saving} onOpen={() => setEditingAvatar(true)} />
        </div>
      </BackHeader>
      {editingAvatar && <AvatarEditor user={preview} onClose={() => setEditingAvatar(false)}
        onApply={avatar => setPersonal(values => ({ ...values, avatar }))} />}
      {account.avatar && <p className="profile-photo-status"><button type="button" className="btn btn-outline"
        disabled={saving} onClick={() => setPersonal(values => ({ ...values, avatar: null }))}>Remove photo</button></p>}
      <form className="profile-editor" onSubmit={save} aria-busy={saving}>
        <fieldset className="profile-edit-fields" disabled={saving}>
          <fieldset className="profile-field-group profile-personal-fields">
            <legend>Personal information</legend>
            {!user?.isGuest && user?.email && <p className="profile-edit-email">{user.email}</p>}
            <label>Display name<input className="form-input" value={account.displayName ?? ''} autoComplete="nickname" maxLength={80} required
              onChange={event => setPersonal(values => ({ ...values, displayName: event.target.value }))} /></label>
            {!user?.isGuest && <>
            <div className="profile-measure-fields">
              {[['First name', 'first_name', 'given-name'], ['Last name', 'last_name', 'family-name']].map(([label, field, autoComplete]) => (
                <label key={field}>{label}<input className="form-input" value={account[field]} autoComplete={autoComplete} maxLength={80}
                  required={field === 'first_name' || Boolean(user?.name?.last)}
                  onChange={event => setPersonal(values => ({ ...values, [field]: event.target.value }))} /></label>
              ))}
            </div>
            <label><span>Phone number <small>Optional</small></span><input className="form-input" type="tel" value={account.phone_number}
              autoComplete="tel" maxLength={32} onChange={event => setPersonal(values => ({ ...values, phone_number: event.target.value }))} /></label>
            </>}
          </fieldset>
        </fieldset>
        {error && <p className="alert-box alert-error" role="alert">{error}</p>}
        <motion.button className="btn btn-primary profile-save" type="submit" disabled={saving}
          whileHover={reduced ? undefined : { y: -2 }} whileTap={reduced ? undefined : { scale: .96 }} transition={spring}>
          {saving ? <><span className="spinner" aria-hidden="true" /> Saving…</> : <><Check size={17} /> Save changes</>}
        </motion.button>
      </form>
      <Link className="card profile-card-heading profile-account-link" to="/profile/health"
        state={{ from: 'edit' }} onClick={event => {
          if (saving) event.preventDefault();
          else if (Object.keys(personal).length) { event.preventDefault(); setLeaving(true); }
        }}>
        <span className="profile-icon"><HeartPulse size={20} /></span>
        <div><h2>Health profile</h2><p>Age, measurements, diet and daily goals</p></div><ChevronRight size={18} />
      </Link>
      <ActionDialog open={leaving} title="Discard changes?" description="Your unsaved edits will be lost if you open your health profile." onDismiss={() => setLeaving(false)}>
        <div className="action-buttons">
          <button className="btn btn-outline" type="button" data-initial onClick={() => setLeaving(false)}>Cancel</button>
          <button className="btn action-danger" type="button" onClick={() => navigate('/profile/health', { state: { from: 'edit' } })}>Discard</button>
        </div>
      </ActionDialog>
      <div className="profile-edit-footer">
        <Link className="btn btn-outline" to={back}>Cancel</Link>
        {!user?.isGuest && <DeleteAccountAction compact disabled={saving} />}
      </div>
    </div>
  );
}
