import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { BackHeader, spring } from '../components/TabKit';
import ActionDialog from '../components/ActionDialog';
import useReducedMotion from '../hooks/useReducedMotion';
import { Camera, Check, HeartPulse, ChevronRight } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { accountName, ProfileAvatar } from '../components/ProfileIdentity';
import DeleteAccountAction from '../components/DeleteAccountAction';
import api from '../utils/api';
import { preloadRoute } from '../utils/routeLoaders';
import './Profile.css';

const profilePath = '/profile';

async function prepareAvatar(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 20 * 1024 * 1024) {
    throw new Error('Choose a photo in JPEG, PNG, or WebP format, up to 20 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const source = new Image();
    source.src = url;
    await source.decode();
    const edge = Math.min(source.naturalWidth, source.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 192, 192);
    context.drawImage(source, (source.naturalWidth - edge) / 2, (source.naturalHeight - edge) / 2, edge, edge, 0, 0, 192, 192);
    for (const quality of [0.8, 0.65, 0.5]) {
      const avatar = canvas.toDataURL('image/jpeg', quality);
      if (avatar.length <= 48000) return avatar;
    }
    throw new Error('Choose a photo with less detail or a smaller file.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function EditProfile() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const { state: routeState } = useLocation();
  const [personal, setPersonal] = useState({});
  const [leaving, setLeaving] = useState(false);
  const reduced = useReducedMotion();
  const [saving, setSaving] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState('');
  const photoInput = useRef(null);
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

  async function changePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setPreparing(true);
    try {
      const avatar = await prepareAvatar(file);
      setPersonal(values => ({ ...values, avatar }));
    } catch (failure) {
      setError(failure.message?.startsWith('Choose a photo') ? failure.message : 'This photo couldn’t be opened. Try a JPEG, PNG, or WebP.');
    } finally {
      setPreparing(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    if (savingNow.current || preparing) return;
    savingNow.current = true;
    setSaving(true);
    setError('');
    try {
      if (Object.keys(personal).length) {
        const updates = { ...personal };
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
          <ProfileAvatar user={{ ...user, avatar: account.avatar, displayName: account.displayName, name: { first: account.first_name, last: account.last_name } }} shared />
          <motion.button className="profile-photo-button"
            initial={reduced ? false : { scale: .5, rotate: -18 }} animate={{ scale: 1, rotate: 0 }}
            whileTap={reduced ? undefined : { scale: .83, rotate: 12 }} whileHover={reduced ? undefined : { scale: 1.08, rotate: -7 }}
            transition={spring} type="button" aria-label="Change profile photo" disabled={preparing || saving}
            onClick={() => photoInput.current?.click()}><Camera size={19} aria-hidden="true" /></motion.button>
          <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={changePhoto} />
        </div>
      </BackHeader>
      {account.avatar && <p className="profile-photo-status"><button type="button" className="btn btn-outline"
        disabled={preparing || saving} onClick={() => setPersonal(values => ({ ...values, avatar: null }))}>Remove photo</button></p>}
      {preparing && <p className="profile-photo-status" role="status">Preparing profile photo…</p>}
      <form className="profile-editor" onSubmit={save} aria-busy={saving}>
        <fieldset className="profile-edit-fields" disabled={saving}>
          <fieldset className="profile-field-group profile-personal-fields">
            <legend>Personal information</legend>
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
            <label>Email<input className="form-input" type="email" value={user?.email ?? ''} readOnly autoComplete="email" /></label>
            <label><span>Phone number <small>Optional</small></span><input className="form-input" type="tel" value={account.phone_number}
              autoComplete="tel" maxLength={32} onChange={event => setPersonal(values => ({ ...values, phone_number: event.target.value }))} /></label>
            </>}
          </fieldset>
        </fieldset>
        {error && <p className="alert-box alert-error" role="alert">{error}</p>}
        <motion.button className="btn btn-primary profile-save" type="submit" disabled={saving || preparing}
          whileHover={reduced ? undefined : { y: -2 }} whileTap={reduced ? undefined : { scale: .96 }} transition={spring}>
          {saving ? <><span className="spinner" aria-hidden="true" /> Saving…</> : <><Check size={17} /> Save changes</>}
        </motion.button>
      </form>
      <Link className="card profile-card-heading profile-account-link" to="/profile/health"
        state={{ from: 'edit' }} onClick={event => {
          if (saving || preparing) event.preventDefault();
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
