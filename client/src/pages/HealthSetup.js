import { LoadSlot } from '../components/RouteLoading';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft, ArrowRight, Check, Flower2, Droplet, Activity, HeartPulse,
  Leaf, Target, Dumbbell, Footprints, Carrot, Drumstick, Egg, Sprout, Salad, Armchair, Bike, Stethoscope,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Ruler from '../components/MeasurementRuler';
import AllergyChips from '../components/AllergyChips';
import Brand from '../components/Brand';
import { rememberGuestHealth } from '../utils/healthOnboarding';
import { leanArrow, useStepSlide, useInstant, FoodSticker, PillRow, SkyHeader, spring, Tech } from '../components/TabKit';
import api from '../utils/api';
import { lifestyles, useHealthProfile } from '../utils/healthProfile';
import { maintenance } from '../utils/energyEstimate';
import macroGoals from '../utils/macroGoals';
import './HealthSetup.css';

const titles = ['Your goals', 'Your numbers', 'Your routine', 'Daily targets'];
const concerns = [
  ['PCOS / PCOD', Flower2], ['Diabetes / Sugar Control', Droplet], ['Thyroid', Activity],
  ['High BP', HeartPulse], ['Acidity / Gut Health', Leaf],
];
const goals = [['Weight Loss', Target], ['Muscle Gain', Dumbbell], ['Just Staying Fit', Footprints]];
const diets = [['Veg', Carrot], ['Non-Veg', Drumstick], ['Eggetarian', Egg], ['Vegan', Sprout], ['Jain', Salad]];
const activities = [[Armchair, 'Mostly seated'], [Footprints, 'Regular walks'], [Bike, 'Frequent exercise']];
const stayFit = 'Just Staying Fit';

function Choice({ icon: Icon, label, active, note, onClick }) {
  return <motion.button type="button" className="health-choice" aria-pressed={active} onClick={onClick}
    whileTap={{ scale: .93 }} transition={spring}>
    <motion.span className="choice-art" aria-hidden="true" initial={false}
      animate={{ scale: active ? 1.15 : 1, rotate: active ? -9 : 0 }} transition={spring}>
      <Icon size="1em" strokeWidth={2.4} fill="var(--wash)" />
    </motion.span>
    <span>{label}{note && <small>{note}</small>}</span>
    {active && <motion.i initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring}><Check size={12} strokeWidth={3} /></motion.i>}
  </motion.button>;
}

const toggle = (items, item) => items.includes(item) ? items.filter(value => value !== item) : [...items, item];

function Preferences({ form, patch }) {
  const conditions = form.medical_conditions;
  const selected = form.wellness_goals;
  const extras = conditions.filter(name => !concerns.some(([label]) => label === name));
  function setCondition(name) {
    patch({ medical_conditions: toggle(conditions, name), wellness_goals: selected.filter(goal => goal !== stayFit) });
  }
  function setGoal(name) {
    if (name === stayFit) {
      patch({ wellness_goals: selected.includes(name) ? [] : [name], medical_conditions: [] });
    } else {
      patch({ wellness_goals: toggle(selected.filter(goal => goal !== stayFit), name) });
    }
  }
  return <>
    <h2>What matters to you?</h2>
    <p className="setup-tip">Choose any that apply. You can leave this blank.</p>
    <div className="choice-matrix" role="group" aria-label="Health concerns and goals">
      {[...concerns, ...extras.map(label => [label, Stethoscope])].map(([name, icon]) =>
        <Choice key={name} icon={icon} label={name} active={conditions.includes(name)} onClick={() => setCondition(name)} />)}
      {goals.map(([name, icon]) => <Choice key={name} icon={icon} label={name === stayFit ? 'None / Just Staying Fit' : name}
        active={selected.includes(name)} onClick={() => setGoal(name)} />)}
    </div>
    <AllergyChips selected={form.allergies} onChange={allergies => patch({ allergies })} />
  </>;
}

function Numbers({ form, patch }) {
  return <>
    <h2>Measurements</h2>
    <p className="setup-tip">Swipe a ruler or tap + or −. Tap Set to use a suggested value.</p>
    <Ruler label="Age" unit="yr" value={form.age} min={1} max={130} start={25} change={age => patch({ age })} />
    <Ruler label="Height" unit="cm" value={form.height} min={50} max={240} start={170} change={height => patch({ height })} />
    <Ruler label="Weight" unit="kg" value={form.weight} min={10} max={250} step={.5} start={65} change={weight => patch({ weight })} />
    <Ruler label="Target weight" unit="kg" value={form.target_weight} min={10} max={250} step={.5}
      start={60} clearable change={target_weight => patch({ target_weight })} />
    <p className="setup-tip">Target weight is optional. It won’t change your calories.</p>
  </>;
}

function Routine({ form, patch, mode, setMode, canEstimate }) {
  return <>
    <h2>Activity level</h2>
    <div className="choice-matrix activity-matrix" role="group" aria-label="Activity level">
      {lifestyles.map(({ value, label }, i) => <Choice key={value} icon={activities[i][0]} label={label}
        note={activities[i][1]} active={form.lifestyle_type === value} onClick={() => patch({ lifestyle_type: value })} />)}
    </div>
    <h2>Diet preference</h2>
    <div className="choice-matrix" role="group" aria-label="Diet preference">
      {diets.map(([label, icon]) => <Choice key={label} icon={icon} label={label}
        active={form.diet_preference === label} onClick={() => patch({ diet_preference: form.diet_preference === label ? null : label })} />)}
    </div>
    <p className="setup-tip">Leave diet unselected if you have no preference.</p>
    {canEstimate && <div className="estimate-choice">
      <h2>Estimate daily calories?</h2>
      <p className="setup-tip">Choose an adult maintenance equation for your summary. Skip during pregnancy, breastfeeding or a medical nutrition plan.</p>
      <PillRow label="Choose an equation" options={['Off', 'Female', 'Male']}
        value={['Female', 'Male'].includes(mode) ? mode : 'Off'} onChange={setMode} />
    </div>}
  </>;
}

function Targets({ form, mode, setMode, custom, setCustom, calories, canEstimate }) {
  const macros = calories ? macroGoals(calories) : { protein: 50, carbs: 275, fat: 65 };
  return <>
    <div className="health-summary">
      <span className="setup-bowl"><FoodSticker name="bowl" /></span>
      <h2>{calories ? 'Your daily plan' : 'Daily reference'}</h2>
      <strong><Tech counter value={calories ?? 2000} /> <small>kcal</small></strong>
      <div>{Object.entries(macros).map(([key, value]) =>
        <span className={'plan-' + key} key={key}><b>{value} g</b>{key === 'fat' ? 'Fats' : key}</span>)}</div>
    </div>
    <p className="setup-tip summary-details">{[form.lifestyle_type, form.diet_preference, form.height && form.height + ' cm',
      form.weight && form.weight + ' kg', form.target_weight && 'Target ' + form.target_weight + ' kg'].filter(Boolean).join(' · ')}</p>
    <h2>Calorie goal</h2>
    <PillRow label="Calorie goal" options={canEstimate ? ['Reference', 'My own', 'Estimate'] : ['Reference', 'My own']}
      value={['Female', 'Male'].includes(mode) ? 'Estimate' : mode} onChange={setMode} />
    {mode === 'My own' && <Ruler label="Daily calories" unit="kcal" value={custom} min={1000} max={5000}
      step={10} start={2000} change={setCustom} />}
    {canEstimate && !['Reference', 'My own'].includes(mode) && <>
      <p className="setup-tip">Adult maintenance equation. We don’t save your equation choice.</p>
      <PillRow label="Maintenance equation" options={['Female', 'Male']} value={mode} onChange={setMode} />
      <p className="setup-tip">Uses current measurements and activity. Skip this estimate during pregnancy or breastfeeding, or if you follow a medical nutrition plan. <a href="https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html" target="_blank" rel="noreferrer">How it’s calculated</a></p>
    </>}
    <p className="setup-tip">{calories ? 'Daily split by energy · 20% protein, 50% carbs, 30% fat. Your concerns and diet don’t change these estimates.'
      : 'General reference values only. Choose a goal to personalize your daily targets.'}</p>
  </>;
}

function Wizard({ profile }) {
  const { user, setUser } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const heading = useRef(null);
  const [step, setStep] = useState(0);
  const panel = useRef(null);
  const instant = useInstant();
  useStepSlide(panel, step);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const onboarding = !user.hasCompletedOrSkippedHealthProfile;
  const [initial] = useState(() => ({
    age: user.age || null, height: profile?.height, weight: profile?.weight, target_weight: profile?.target_weight ?? null,
    lifestyle_type: profile?.lifestyle_type, diet_preference: profile?.diet_preference ?? null,
    allergies: profile?.allergies || [], medical_conditions: profile?.medical_conditions || [], wellness_goals: profile?.wellness_goals || [],
  }));
  const [form, setForm] = useState(initial);
  const patch = values => { setForm(previous => ({ ...previous, ...values })); setError(''); };
  const [custom, setCustom] = useState(user.calorieGoal || 2000);
  const [mode, setMode] = useState(user.calorieGoal ? 'My own' : 'Reference');
  const canEstimate = Boolean(form.age >= 19 && form.weight && form.height && form.lifestyle_type);
  const targetMode = !canEstimate && !['My own', 'Reference'].includes(mode) ? 'Reference' : mode;
  const calories = targetMode === 'My own' ? custom : maintenance(form, targetMode);
  const back = state?.from === 'overview' ? '/dashboard' : state?.from === 'settings' ? '/profile/account' : state?.from === 'edit' ? '/profile/edit' : '/profile';
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  function go(next) {
    setError('');
    setStep(next);
  }

  function advance() {
    if (busy) return;
    if (!onboarding && step === 1 && (!form.age || !form.height || !form.weight)) {
      setError('Set your age, height and current weight to continue.');
      return;
    }
    if (!onboarding && step === 2 && !form.lifestyle_type) {
      setError('Choose your activity level to continue.');
      return;
    }
    if (step < 3) { go(step + 1); return; }
    if (targetMode === 'Estimate') { setError('Choose an equation or select another goal option.'); return; }
    if (targetMode !== 'Reference' && (!calories || calories < 100)) {
      setError('No estimate available for these values. Check your entries or choose your own goal.');
      return;
    }
    save();
  }

  async function save({ skipAll = false } = {}) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { age, ...fields } = form;
      const { data } = skipAll
        ? await api.put('/health-profiles/skip')
        : await api.put('/health-profiles/setup', {
          profile: fields, ...(age != null && user.age !== age ? { age } : {}),
          ...(onboarding ? { partial: true } : {}),
          calories,
        });
      if (data.user.user_id !== user.user_id) throw new Error('Session changed');
      rememberGuestHealth(data.user);
      setUser(previous => previous?.user_id === data.user.user_id ? { ...previous, ...data.user } : previous);
      if (skipAll) window.dispatchEvent(new CustomEvent('nutriscan:toast', {
        detail: 'You can customize your health goals anytime in Profile!',
      }));
      if (!skipAll) window.dispatchEvent(new CustomEvent('nutriscan:toast', { detail: 'Saved' }));
      navigate(onboarding || state?.from === 'overview' ? '/dashboard' : '/profile', {
        replace: true, state: skipAll ? null : { profileSaved: true },
      });
    } catch (failure) {
      setError(failure.response?.data?.message || 'Couldn’t save your profile. Try again.');
      setBusy(false);
    }
  }

  const skipAll = () => save({ skipAll: true });
  return <>
    {onboarding && <header className="workspace-header">
      <div className="app-bar">
        <Brand />
        <div className="workspace-actions">
          <button type="button" className="tag setup-skip" disabled={busy} onClick={skipAll}>Skip</button>
        </div>
      </div>
    </header>}
    <div className="page sky-tab sky-subpage setup-page">
      <SkyHeader eyebrow="Health profile" title={titles[step]} headingRef={heading} badge={'Step ' + (step + 1) + ' of 4'} />
      <section className="tab-card setup-panel">
        <div className="setup-progress" role="progressbar" aria-label="Health setup" aria-valuenow={step + 1} aria-valuemin={0} aria-valuemax={4}>
          <motion.div initial={false} animate={{ scaleX: (step + 1) / 4 }} transition={instant ? { duration: 0 } : spring} />
        </div>
        <fieldset disabled={busy}>
          <div ref={panel} key={step}>
            {step === 0 && <Preferences form={form} patch={patch} />}
            {step === 1 && <Numbers form={form} patch={patch} />}
            {step === 2 && <Routine canEstimate={canEstimate} form={form} patch={patch} mode={targetMode}
              setMode={value => setMode(value === 'Off' ? user.calorieGoal ? 'My own' : 'Reference' : value)} />}
            {step === 3 && <Targets canEstimate={canEstimate} form={form} calories={calories} mode={targetMode} custom={custom}
              setMode={value => { setError(''); setMode(value); }} setCustom={setCustom} />}
          </div>
        </fieldset>
        {error && <p className="alert-box alert-error" role="alert">{error}</p>}
        <div className="setup-actions">
          {step > 0 ? <button className="btn btn-outline" disabled={busy} onPointerMove={leanArrow} onPointerLeave={leanArrow} onPointerCancel={leanArrow} onClick={() => go(step - 1)}><ArrowLeft size={16} />Back</button>
            : !onboarding && <Link to={back} className="btn btn-outline">Cancel</Link>}
          <motion.button className="btn btn-primary" disabled={busy} aria-busy={busy} onClick={advance}
            onPointerMove={leanArrow} onPointerLeave={leanArrow} onPointerCancel={leanArrow}>
            {busy ? 'Saving…' : step === 3 ? 'Save health profile' : 'Continue'}{step !== 3 && <ArrowRight size={17} />}
          </motion.button>
        </div>
      </section>
    </div>
  </>;
}

export default function HealthSetup() {
  const { user } = useAuth();
  // No health data to fetch for first-time users. Mount the wizard immediately.
  return user.hasCompletedOrSkippedHealthProfile ? <EditHealthProfile /> : <Wizard profile={null} />;
}

function EditHealthProfile() {
  const { profile, state, retry } = useHealthProfile();
  return <LoadSlot pending={state === 'loading'} kind="health">
    {state === 'ready' ? <Wizard profile={profile} /> : (
      <div className="page sky-tab sky-subpage">
        <SkyHeader title="Health profile" />
        <div className="tab-card tab-empty" role="alert">Couldn’t load your profile.<button className="btn btn-primary" onClick={retry}>Try again</button></div>
      </div>
    )}
  </LoadSlot>;
}
