import { useEffect, useState } from 'react';
import { Activity, Camera, Check, Cloud, LogOut, Target, UserRound, ChevronDown, ChevronRight, Flame, HeartPulse, Pencil, Ruler, Settings, Shield, Weight, Zap } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { accountName } from '../components/ProfileIdentity';
import useReducedMotion from '../hooks/useReducedMotion';
import api from '../utils/api';
import { prepareAvatar } from '../utils/privatePhotos';
import { dateKey } from '../utils/mealDate';
import { healthFields, lifestyles, useHealthProfile } from '../utils/healthProfile';
import { preloadRoute } from '../utils/routeLoaders';
import { Tech } from '../components/TabKit';
import AvatarEditor, { Portrait } from '../components/AvatarEditor';
import ProfileSky from '../components/ProfileSky';
import StoredMealPhoto from '../components/StoredMealPhoto';
import ShinyText from '../components/ui/ShinyText';
import { motion } from 'motion/react';
import './Profile.css';
import './ProfileStory.css';

function dailyTargets(user) {
  const macros = user.macroGoals || { protein: 50, carbs: 275, fat: 65 };
  return [
    ['Calories', number.format(user.calorieGoal || 2000) + ' kcal'], ['Protein', macros.protein + ' g'],
    ['Carbs', macros.carbs + ' g'], ['Fat', macros.fat + ' g'], ['Sugar', '50 g'], ['Sodium', '2,300 mg'],
  ];
}
const measurements = [
  { name: 'Weight', field: 'weight', unit: 'kg', Icon: Weight },
  { name: 'Height', field: 'height', unit: 'cm', Icon: Ruler },
  { name: 'BMI', field: 'bmi', Icon: Activity },
];
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const editPath = '/profile/edit';
const settingsPath = '/profile/account';

function useMealSummary(userId) {
  const [today, setToday] = useState(() => dateKey());
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const next = new Date();
    next.setHours(24, 0, 0, 0);
    const refresh = () => setToday(dateKey());
    const timer = setTimeout(refresh, Math.max(1, next.getTime() - Date.now()));
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [today]);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/consumption/profile', { signal: controller.signal, params: { date: today } })
      .then(({ data }) => {
        if (!controller.signal.aborted) setResult({ userId, today, data });
      }).catch(() => {
        if (!controller.signal.aborted) setResult({ userId, today, error: true });
      });
    return () => controller.abort();
  }, [today, userId, attempt]);
  const current = result?.userId === userId && result?.today === today ? result : null;
  return { ...current, retry: () => { setResult(null); setAttempt(value => value + 1); } };
}

function MealMemories({ summary }) {
  const reduced = useReducedMotion();
  const [front, setFront] = useState(null);
  const photos = summary.data?.photos || [];
  return <section className="meal-memories" aria-labelledby="memories-title">
    <div className="memory-title">
      <h2 id="memories-title"><ShinyText>Today’s Meal Memories</ShinyText></h2>
      <Link className="icon-button" to="/log-food?scan=1" aria-label="Log a meal photo"><Camera size={20} /></Link>
    </div>
    {summary.error ? <div className="memory-empty" role="alert">
      <p>Your meals couldn’t load.</p><button type="button" className="btn btn-outline" onClick={summary.retry}>Try again</button>
    </div> : !summary.data ? <p className="memory-empty" role="status">Loading your meals…</p>
      : !photos.length ? <Link to="/log-food?scan=1" className="memory-empty">
        <Camera size={25} aria-hidden="true" /><strong>Log a meal photo</strong>
        <span>Today’s photos will appear here.</span>
      </Link> : <div className="memory-stack" data-count={photos.length}>
        {photos.map((photo, index) => {
          const selected = front === photo.record_id;
          const angle = photos.length === 1 ? -4 : photos.length === 2 ? [-7, 7][index] : [-9, -1, 9][index];
          return <motion.button key={photo.record_id} className="memory-print" type="button"
            aria-pressed={selected} onClick={() => setFront(selected ? null : photo.record_id)}
            style={{ zIndex: selected ? 4 : index === 1 ? 2 : 1 }}
            initial={false} animate={{ rotate: selected ? 0 : angle, y: selected ? -8 : Math.abs(angle), scale: selected ? 1.1 : 1 }}
            whileTap={reduced ? undefined : { scale: .96 }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 340, damping: 24 }}>
            <StoredMealPhoto id={photo.photo_id} />
            <span className="memory-caption">{photo.meal_name || 'Meal'} · {photo.time}</span>
          </motion.button>;
        })}
      </div>}
  </section>;
}

function ProfileStory({ user, summary, activity, diet }) {
  const { logout, setUser } = useAuth();
  const [editingAvatar, setEditingAvatar] = useState(false);
  async function saveAvatar(avatar) {
    const { data } = await api.put('/users/me', { avatar: await prepareAvatar(avatar) });
    setUser(current => current?.user_id === user.user_id ? { ...current, avatar: data.avatar } : current);
  }
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const { state } = useLocation();
  const reduced = useReducedMotion();
  const goal = user.calorieGoal || 2000;
  const { data } = summary;

  async function leave() {
    setLeaving(true);
    const ended = await logout();
    if (!ended) {
      setLeaving(false);
      setLogoutError(true);
      return;
    }
    navigate('/login', { replace: true });
  }

  return <>
    {logoutError && <p className="alert-box alert-error" role="alert">Couldn’t confirm sign-out. Check your connection and try again.</p>}
    <ProfileSky user={user}>
      <Portrait user={user} onOpen={() => setEditingAvatar(true)} />
    </ProfileSky>
    {editingAvatar && <AvatarEditor user={user} onClose={() => setEditingAvatar(false)} onApply={saveAvatar} />}
    <section className="story-bio" aria-label={user.isGuest ? 'Guest profile' : 'Your account'}>
      <h1><Tech>{accountName(user)}</Tech></h1>
      {!user.isGuest && user.email && <p className="story-email">{user.email}</p>}
      <dl className="story-stats">
        <div><dt>Day streak</dt><dd>{data ? number.format(data.streak) : '—'}</dd></div>
        <div><dt>Meals logged</dt><dd>{data ? number.format(data.total) : '—'}</dd></div>
        <div><dt>{user.calorieGoal ? 'Goal progress' : 'Daily reference'}</dt>
          <dd>{data ? number.format(100 * data.calories / goal) + '%' : '—'}</dd></div>
      </dl>
      <div className="story-tags">
        <span><UserRound size={13} />{user.isGuest ? 'Guest Mode' : 'Member'}</span>
        <span><Target size={13} />{number.format(goal)} kcal {user.calorieGoal ? 'goal' : 'reference'}</span>
        {diet && <span>{diet}</span>}
        {activity && <span><Activity size={13} />{activity.label} activity</span>}
      </div>
      <div className="story-actions">
        <Link to={editPath} className="btn btn-outline" viewTransition={!reduced}><Pencil size={15} />Edit profile</Link>
        {user.isGuest && <button type="button" className="btn btn-outline" disabled={leaving} onClick={leave}>
          <LogOut size={15} />{leaving ? 'Signing out…' : 'Sign out'}</button>}
      </div>
      {state?.profileSaved && <div className="profile-status" role="status"><p><Check size={17} />Profile saved</p></div>}
    </section>
    {user.isGuest && <Link to="/register" className="story-sync">
      <Cloud size={23} aria-hidden="true" /><div><strong>Create an account</strong>
        <p>Sync your meals and progress across devices.</p></div><ChevronRight size={19} aria-hidden="true" />
    </Link>}
    <MealMemories summary={summary} />
  </>;
}

export default function Profile() {
  const { user } = useAuth();
  const summary = useMealSummary(user.user_id);
  useEffect(() => {
    preloadRoute(editPath);
    preloadRoute('/profile/health');
    if (!user.isGuest) preloadRoute(settingsPath);
  }, [user.isGuest]);
  return <div className="page profile-page account-surface profile-story">
    <AccountProfile user={user} summary={summary} />
  </div>;
}

function AccountProfile({ user, summary }) {
  const reduced = useReducedMotion();
  const { profile, state, retry } = useHealthProfile();
  const activity = lifestyles.find(item => item.value === profile?.lifestyle_type);
  const intake = summary.data;
  return (
    <>
      <ProfileStory user={user} summary={summary} activity={activity} diet={profile?.diet_preference} />
      <section className="card profile-card profile-nutrition" aria-labelledby="profile-nutrition-title">
        <div className="profile-card-heading">
          <span className="profile-icon"><Activity size={20} aria-hidden="true" /></span>
          <div><h2 id="profile-nutrition-title"><ShinyText>Today’s nutrition</ShinyText></h2></div>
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
              <div><h2 id="measurements-title"><ShinyText>Health overview</ShinyText></h2>{activity && <p>{activity.label} activity</p>}</div>
              {profile && <Link className="profile-card-link" to="/profile/health" aria-label="Edit health profile"><Pencil size={18} /></Link>}
            </div>
            {profile ? <dl className="profile-measurements">
              {measurements.map(({ name, field, unit, Icon }) => <div key={field}>
                <dt><Icon size={15} aria-hidden="true" />{name}</dt>
                <dd>{Number(profile[field]) > 0 ? profile[field] : '—'}{unit && Number(profile[field]) > 0 && <small> {unit}</small>}</dd>
              </div>)}
            </dl> : <div className="profile-empty">
              <p>Add your height, weight, and activity level to see them here.</p>
              <Link to="/profile/health" className="btn btn-primary" viewTransition={!reduced}>Set up health profile</Link>
            </div>}
          </section>
          <section className="card profile-card" aria-labelledby="health-details-title">
            <div className="profile-card-heading">
              <span className="profile-icon"><Shield size={20} aria-hidden="true" /></span>
              <div><h2 id="health-details-title"><ShinyText>Health details</ShinyText></h2></div>
            </div>
            <dl className="profile-details">
              {profile?.target_weight != null && <div><dt>Target weight</dt><dd>{profile.target_weight} kg</dd></div>}
              {!!profile?.wellness_goals?.length && <div><dt>Goals</dt><dd>{profile.wellness_goals.join(', ')}</dd></div>}
              {healthFields.map(([field, label]) => <div key={field}>
                <dt>{label}</dt>
                <dd>{profile?.[field]?.length ? <ul>{profile[field].map((entry, index) => <li key={index}>{entry}</li>)}</ul> : 'None added'}</dd>
              </div>)}
            </dl>
          </section>
        </div>}

      <details className="card profile-references">
        <summary>{user.calorieGoal ? 'Daily targets and references' : 'Daily nutrition reference values'} <ChevronDown size={19} aria-hidden="true" /></summary>
        <dl>{dailyTargets(user).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </details>
      {!user.isGuest && <Link to={settingsPath} className="card profile-card profile-card-heading profile-account-link" viewTransition={!reduced}
        onFocus={() => preloadRoute(settingsPath)} onPointerEnter={() => preloadRoute(settingsPath)}>
        <span className="profile-icon"><Settings size={20} aria-hidden="true" /></span>
        <div><h2><ShinyText>Account Settings</ShinyText></h2></div><ChevronRight size={19} aria-hidden="true" />
      </Link>}
    </>
  );
}
