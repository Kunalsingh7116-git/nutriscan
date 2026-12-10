import { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ProfileAvatar, ProfilePageHeader } from '../components/ProfileIdentity';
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
  if (!file.type.startsWith('image/') || file.size > 20 * 1024 * 1024) throw new Error('Choose a photo smaller than 20 MB.');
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
    return canvas.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function HealthFields({ profile, edits, onChange }) {
  const form = { ...healthValues(profile), ...edits };
  const required = Boolean(profile || Object.values(edits).some(Boolean));
  return (
    <fieldset className="profile-field-group" id="edit-health">
      <legend>Health details</legend>
      <div className="profile-measure-fields">
        {[['Weight', 'weight', 'kg', 'kilograms'], ['Height', 'height', 'cm', 'centimeters']].map(([name, field, unit, ariaUnit]) => <label key={field}>
          <span>{name}</span>
          <span className="profile-unit-input"><input className="form-input" type="number" step="any" min="0.1" inputMode="decimal"
            aria-label={name + ' in ' + ariaUnit} value={form[field]} required={required}
            onChange={event => onChange(field, event.target.value)} /><span aria-hidden="true">{unit}</span></span>
        </label>)}
      </div>
      <fieldset className="profile-activity">
        <legend>Activity level</legend>
        <div className="profile-options">
          {lifestyles.map(({ value, label }) => <label key={value}>
            <input type="radio" name="activity" value={value} checked={form.lifestyle_type === value} required={required}
              onChange={() => onChange('lifestyle_type', value)} /><span>{label}</span>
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
      const profileForm = { ...healthValues(profile), ...health };
      if (state === 'ready' && Object.keys(health).length && (profile || Object.values(health).some(Boolean))) {
        const { data } = await api.put('/health-profiles', {
          weight: Number(profileForm.weight), height: Number(profileForm.height),
          lifestyle_type: profileForm.lifestyle_type, allergies: splitEntries(profileForm.allergies),
          medical_conditions: splitEntries(profileForm.medical_conditions),
        });
        healthSaved = true;
        setProfile(data);
        setHealth({});
      }
      if (Object.keys(personal).length) {
        const { data } = await api.put('/users/me', personal);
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
        <ProfileAvatar user={{ ...user, avatar: account.avatar, name: { first: account.first_name, last: account.last_name } }} shared />
        <button className="profile-photo-button" type="button" aria-label="Change profile photo" disabled={preparing || saving}
          onClick={() => photoInput.current?.click()}><Camera size={19} aria-hidden="true" /></button>
        <input ref={photoInput} type="file" accept="image/*" capture="user" hidden onChange={changePhoto} />
      </div>
      {preparing && <p className="profile-photo-status" role="status">Preparing profile photo…</p>}
      <form className="profile-editor" onSubmit={save} aria-busy={saving}>
        <fieldset className="profile-edit-fields" disabled={saving}>
          {healthFirst && healthContent}
          <fieldset className="profile-field-group profile-personal-fields">
            <legend>Personal information</legend>
            <div className="profile-measure-fields">
              {[['First name', 'first_name', 'given-name'], ['Last name', 'last_name', 'family-name']].map(([label, field, autoComplete]) => (
                <label key={field}>{label}<input className="form-input" value={account[field]} autoComplete={autoComplete} maxLength={80} required
                  onChange={event => setPersonal(values => ({ ...values, [field]: event.target.value }))} /></label>
              ))}
            </div>
            <label>Email<input className="form-input" type="email" value={user?.email ?? ''} readOnly autoComplete="email" /></label>
            <label>Phone number <small>Optional</small><input className="form-input" type="tel" value={account.phone_number}
              autoComplete="tel" maxLength={32} onChange={event => setPersonal(values => ({ ...values, phone_number: event.target.value }))} /></label>
          </fieldset>
          {!healthFirst && healthContent}
        </fieldset>
        {error && <p className="alert-box alert-error" role="alert">{error}</p>}
        <button className="btn btn-primary profile-save" type="submit" disabled={saving || preparing}>{saving ? 'Saving…' : 'Save changes'}</button>
      </form>
      <div className="profile-edit-footer">
        <Link className="btn btn-outline" to={back}>Cancel</Link>
        <DeleteAccountAction compact disabled={saving} />
      </div>
    </div>
  );
}
