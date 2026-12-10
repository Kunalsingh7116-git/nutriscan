import { useEffect, useState } from 'react';
import { Activity, Check, ChevronDown, ChevronRight, Flame, HeartPulse, Pencil, Ruler, Settings, Shield, Weight, Zap } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { accountName, ProfileAvatar, ProfilePageHeader } from '../components/ProfileIdentity';
import useReducedMotion from '../hooks/useReducedMotion';
import api from '../utils/api';
import { dateKey } from '../utils/mealDate';
import { healthFields, lifestyles, useHealthProfile } from '../utils/healthProfile';
import { preloadRoute } from '../utils/routeLoaders';
import './Profile.css';

const references = [
  ['Calories', '2,000 kcal'], ['Protein', '50 g'], ['Carbs', '275 g'],
  ['Fat', '65 g'], ['Sugar', '50 g'], ['Sodium', '2,300 mg'],
];
const measurements = [
  { name: 'Weight', field: 'weight', unit: 'kg', Icon: Weight },
  { name: 'Height', field: 'height', unit: 'cm', Icon: Ruler },
  { name: 'BMI', field: 'bmi', Icon: Activity },
];
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const editPath = '/profile/edit';
const settingsPath = '/profile/account';

export default function Profile() {
  const { user } = useAuth();
  return user?.isGuest ? <GuestProfile user={user} /> : <AccountProfile user={user} />;
}

function GuestProfile({ user }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const { state: routeState } = useLocation();
  const reduced = useReducedMotion();

  async function leave() {
    setLeaving(true);
    const ended = await logout();
    navigate('/login', { replace: true, state: { logoutFailed: !ended } });
  }

  return <div className="page profile-page account-surface">
    <ProfilePageHeader title="Your profile" />
    <section className="account-identity account-identity-centered" aria-label="Guest profile">
      <ProfileAvatar user={user} shared />
      <div><h2>{user.displayName || user.name?.first || 'Guest'}</h2><p>Your nutrition journey is saved on this device. Create an account to access your data across devices.</p></div>
      <Link to={editPath} className="btn btn-outline" viewTransition={!reduced}><Pencil size={15} aria-hidden="true" /> Edit profile</Link>
      <button type="button" className="btn btn-primary" disabled={leaving} onClick={() => navigate('/register')}>Create an account</button>
      <button type="button" className="btn btn-outline" disabled={leaving} onClick={leave}>Sign out</button>
    </section>
    {routeState?.profileSaved && <div className="profile-status" role="status"><p><Check size={17} aria-hidden="true" /> Profile saved</p></div>}
  </div>;
}

function AccountProfile({ user }) {
  const { state: routeState } = useLocation();
  const reduced = useReducedMotion();
  const { profile, state, retry } = useHealthProfile();
  const [intake, setIntake] = useState(null);
  const today = dateKey();
  const activity = lifestyles.find(item => item.value === profile?.lifestyle_type);

  useEffect(() => { preloadRoute(editPath); preloadRoute(settingsPath); }, []);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/daily-intake', { signal: controller.signal, params: { from: today, to: today } })
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          const day = data.find(item => item.date === today);
          setIntake({ calories: day?.total_calories ?? 0, protein: day?.total_protein ?? 0 });
        }
      }).catch(() => {});
    return () => controller.abort();
  }, [today]);

  return (
    <div className="page profile-page account-surface">
      <ProfilePageHeader title="Your profile">
        <Link to={settingsPath} className="icon-button profile-settings-shortcut" aria-label="Open account settings" viewTransition={!reduced}
          onPointerEnter={() => preloadRoute(settingsPath)} onFocus={() => preloadRoute(settingsPath)}><Settings size={20} aria-hidden="true" /></Link>
      </ProfilePageHeader>
      <section className="account-identity account-identity-centered" aria-label="Your account">
        <ProfileAvatar user={user} shared />
        <div><h2>{accountName(user)}</h2>{user?.email && <p>{user.email}</p>}</div>
        <Link to={editPath} className="btn btn-outline" viewTransition={!reduced}
          onPointerEnter={() => preloadRoute(editPath)} onFocus={() => preloadRoute(editPath)}><Pencil size={15} aria-hidden="true" /> Edit profile</Link>
      </section>
      {routeState?.profileSaved && <div className="profile-status" role="status"><p><Check size={17} aria-hidden="true" /> Profile saved</p></div>}

      <section className="card profile-card profile-nutrition" aria-labelledby="profile-nutrition-title">
        <div className="profile-card-heading">
          <span className="profile-icon"><Activity size={20} aria-hidden="true" /></span>
          <div><h2 id="profile-nutrition-title">Today’s nutrition</h2></div>
          <Link to="/dashboard" className="profile-card-link" aria-label="View nutrition overview"><ChevronRight size={20} aria-hidden="true" /></Link>
        </div>
        <dl className="profile-nutrition-stats">
          <div><dt><Flame size={16} aria-hidden="true" /> Calories</dt><dd>{intake ? number.format(intake.calories) : '—'} <small>kcal</small></dd></div>
          <div><dt><Zap size={16} aria-hidden="true" /> Protein</dt><dd>{intake ? number.format(intake.protein) : '—'} <small>g</small></dd></div>
        </dl>
      </section>

      {state === 'loading' ? <p role="status" className="loading"><span className="spinner" aria-hidden="true" />Loading health profile…</p>
        : state === 'error' ? <section className="card profile-load-error" aria-label="Health profile">
          <p role="alert">Your health profile couldn’t load.</p>
          <button className="btn btn-outline" type="button" onClick={retry}>Try again</button>
        </section> : <div className="profile-sections" id="health-profile">
          <section className="card profile-card" aria-labelledby="measurements-title">
            <div className="profile-card-heading">
              <span className="profile-icon"><HeartPulse size={20} aria-hidden="true" /></span>
              <div><h2 id="measurements-title">Health overview</h2>{activity && <p>{activity.label} activity</p>}</div>
            </div>
            {profile ? <dl className="profile-measurements">
              {measurements.map(({ name, field, unit, Icon }) => <div key={field}>
                <dt><Icon size={15} aria-hidden="true" />{name}</dt>
                <dd>{Number(profile[field]) > 0 ? profile[field] : '—'}{unit && Number(profile[field]) > 0 && <small> {unit}</small>}</dd>
              </div>)}
            </dl> : <div className="profile-empty">
              <p>Add your height, weight, and activity level to see them here.</p>
              <Link to={editPath} state={{ section: 'health' }} className="btn btn-primary" viewTransition={!reduced}>Set up health profile</Link>
            </div>}
          </section>
          <section className="card profile-card" aria-labelledby="health-details-title">
            <div className="profile-card-heading">
              <span className="profile-icon"><Shield size={20} aria-hidden="true" /></span>
              <div><h2 id="health-details-title">Health details</h2></div>
            </div>
            <dl className="profile-details">
              {healthFields.map(([field, label]) => <div key={field}>
                <dt>{label}</dt>
                <dd>{profile?.[field]?.length ? <ul>{profile[field].map((entry, index) => <li key={index}>{entry}</li>)}</ul> : 'None added'}</dd>
              </div>)}
            </dl>
          </section>
        </div>}

      <details className="card profile-references">
        <summary>Daily nutrition reference values <ChevronDown size={19} aria-hidden="true" /></summary>
        <dl>{references.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </details>
      <Link to={settingsPath} className="card profile-card profile-card-heading profile-account-link" viewTransition={!reduced}
        onFocus={() => preloadRoute(settingsPath)} onPointerEnter={() => preloadRoute(settingsPath)}>
        <span className="profile-icon"><Settings size={20} aria-hidden="true" /></span>
        <div><h2>Account Settings</h2></div><ChevronRight size={19} aria-hidden="true" />
      </Link>
    </div>
  );
}
