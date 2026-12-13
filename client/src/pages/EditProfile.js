import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import useReducedMotion from '../hooks/useReducedMotion';
import { Camera } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { accountName, ProfileAvatar, ProfilePageHeader } from '../components/ProfileIdentity';
import DeleteAccountAction from '../components/DeleteAccountAction';
import api from '../utils/api';
import { healthFields, lifestyles, useHealthProfile } from '../utils/healthProfile';
import { preloadRoute } from '../utils/routeLoaders';
import './Profile.css';

const profilePath = '/profile';

function healthValues(profile) {
  return {
    weight: profile?.weight == null ? '' : String(profile.weight),
    height: profile?.height == null ? '' : String(profile.height),
    lifestyle_type: profile?.lifestyle_type ?? '',
    allergies: profile?.allergies?.join(', ') ?? '',
    medical_conditions: profile?.medical_conditions?.join(', ') ?? '',
  };
}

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

function HealthFields({ profile, edits, onChange }) {
  const reduced = useReducedMotion();
  const form = { ...healthValues(profile), ...edits };
  return (
    <fieldset className="profile-field-group" id="edit-health">
      <legend>Health details</legend>
      <div className="profile-measure-fields">
        {[['Weight', 'weight', 'kg', 'kilograms'], ['Height', 'height', 'cm', 'centimeters']].map(([name, field, unit, ariaUnit]) => <label key={field}>
          <span>{name}</span>
          <span className="profile-unit-input"><input className="form-input" type="number" step="any" min="0.1" max="700" inputMode="decimal"
            aria-label={name + ' in ' + ariaUnit} value={form[field]}
            onChange={event => onChange(field, event.target.value)} /><span aria-hidden="true">{unit}</span></span>
        </label>)}
      </div>
      <fieldset className="profile-activity">
        <legend>Activity level</legend>
        <div className="profile-options">
          {lifestyles.map(({ value, label }) => <label key={value}>
            <input type="radio" name="activity" value={value} checked={form.lifestyle_type === value}
              onChange={() => onChange('lifestyle_type', value)} /><span>{form.lifestyle_type === value && <motion.i aria-hidden="true" className="activity-fill"
                layoutId={reduced ? undefined : 'activity-pill'} transition={{ type: 'spring', stiffness: 410, damping: 30 }} />}{label}</span>
          </label>)}
        </div>
      </fieldset>
      <div className="profile-health-fields">
        {healthFields.map(([field, label]) => <label key={field}>
          <span>{label} <small>Optional</small></span>
          <textarea className="form-input" rows={2} placeholder="Separate entries with commas" value={form[field]}
            onChange={event => onChange(field, event.target.value)} />
        </label>)}
      </div>
    </fieldset>
  );
}

function splitEntries(value) {
  return [...new Set(value.split(/[,\n]/).map(entry => entry.trim()).filter(Boolean))];
}

export default function EditProfile() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const { state: routeState } = useLocation();
  const { profile, setProfile, state, retry } = useHealthProfile();
  const [personal, setPersonal] = useState({});
  const [health, setHealth] = useState({});
  const [saving, setSaving] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState('');
  const photoInput = useRef(null);
  const savingNow = useRef(false);
  useEffect(() => { preloadRoute(profilePath); preloadRoute('/profile/account'); }, []);
  const account = {
    first_name: user?.name?.first ?? '',
    last_name: user?.name?.last ?? '',
    phone_number: user?.phone_number?.[0] ?? '',
    displayName: user?.isGuest ? user.displayName || user.name?.first : accountName(user),
    profileAge: user?.age ?? '',
    calorieGoal: user?.calorieGoal ?? '',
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
    let healthSaved = false;
    try {
      if (state === 'ready' && Object.keys(health).length) {
        const updates = { ...health };
        for (const field of ['weight', 'height']) {
          if (field in updates) updates[field] = updates[field] === '' ? null : Number(updates[field]);
        }
        for (const [field] of healthFields) {
          if (field in updates) updates[field] = splitEntries(updates[field]);
        }
        const { data } = await api.put('/health-profiles', updates);
        healthSaved = true;
        setProfile(data);
        setHealth({});
      }
      if (Object.keys(personal).length) {
        const updates = { ...personal };
        if (!user?.name?.last && !updates.last_name?.trim()) delete updates.last_name;
        for (const field of ['profileAge', 'calorieGoal']) {
          if (field in updates) updates[field] = updates[field] === '' ? null : Number(updates[field]);
        }
        const { data } = await api.put('/users/me', updates);
        setUser(previous => ({ ...previous, ...data }));
      }
      navigate(profilePath, { replace: true, state: { profileSaved: true } });
    } catch (failure) {
      const message = failure.response?.data?.message || 'Couldn’t save your profile. Try again.';
      setError(healthSaved ? 'Health details were saved. ' + message : message);
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
  }

  const back = routeState?.from === 'settings' ? '/profile/account' : profilePath;
  const healthFirst = routeState?.section === 'health';
  const healthContent = state === 'ready'
    ? <HealthFields profile={profile} edits={health} onChange={(field, value) => setHealth(values => ({ ...values, [field]: value }))} />
    : state === 'loading' ? <p className="profile-health-load" role="status">Loading health details…</p>
      : <div className="profile-health-load"><p role="alert">Your health details couldn’t load.</p><button className="btn btn-outline" type="button" onClick={retry}>Try again</button></div>;

  return (
    <div className="page profile-edit-page account-surface">
      <ProfilePageHeader title="Edit profile" back={back} backLabel={back === profilePath ? 'Back to Profile' : 'Back to Account Settings'} />
      <div className="profile-edit-image">
        <ProfileAvatar user={{ ...user, avatar: account.avatar, displayName: account.displayName, name: { first: account.first_name, last: account.last_name } }} shared />
        <button className="profile-photo-button" type="button" aria-label="Change profile photo" disabled={preparing || saving}
          onClick={() => photoInput.current?.click()}><Camera size={19} aria-hidden="true" /></button>
        <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={changePhoto} />
      </div>
      {account.avatar && <p className="profile-photo-status"><button type="button" className="btn btn-outline"
        disabled={preparing || saving} onClick={() => setPersonal(values => ({ ...values, avatar: null }))}>Remove photo</button></p>}
      {preparing && <p className="profile-photo-status" role="status">Preparing profile photo…</p>}
      <form className="profile-editor" onSubmit={save} aria-busy={saving}>
        <fieldset className="profile-edit-fields" disabled={saving}>
          {healthFirst && healthContent}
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
            <label>Phone number <small>Optional</small><input className="form-input" type="tel" value={account.phone_number}
              autoComplete="tel" maxLength={32} onChange={event => setPersonal(values => ({ ...values, phone_number: event.target.value }))} /></label>
            </>}
            <div className="profile-measure-fields">
              <label>Age <small>Optional</small><input className="form-input" type="number" inputMode="numeric" min="0" max="130" step="1"
                value={account.profileAge} onChange={event => setPersonal(values => ({ ...values, profileAge: event.target.value }))} /></label>
              <label>Daily calorie goal <small>Optional</small><input className="form-input" type="number" inputMode="numeric" min="1" max="20000" step="1"
                value={account.calorieGoal} placeholder="2,000 kcal" onChange={event => setPersonal(values => ({ ...values, calorieGoal: event.target.value }))} /></label>
            </div>
          </fieldset>
          {!healthFirst && healthContent}
        </fieldset>
        {error && <p className="alert-box alert-error" role="alert">{error}</p>}
        <button className="btn btn-primary profile-save" type="submit" disabled={saving || preparing}>{saving ? 'Saving…' : 'Save changes'}</button>
      </form>
      <div className="profile-edit-footer">
        <Link className="btn btn-outline" to={back}>Cancel</Link>
        {!user?.isGuest && <DeleteAccountAction compact disabled={saving} />}
      </div>
    </div>
  );
}
