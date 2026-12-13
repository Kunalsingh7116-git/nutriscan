import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { Beef, CalendarDays, Camera, ChevronLeft, ChevronRight, CircleCheck, Droplet, Flame, Minus, Plus, Utensils, Wheat, Nut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dateKey, mealTime } from '../utils/mealDate';
import api from '../utils/api';
import { getAll } from '../utils/paginatedApi';
import useReducedMotion from '../hooks/useReducedMotion';
import { FoodArt, FoodSticker, number, whole, SkyHeader, spring, Tech, useToday } from '../components/TabKit';
import ShimmerSkeleton from '../components/ui/ShimmerSkeleton';
import LiquidWater from '../components/LiquidWater';
import './Overview.css';

const WeeklyChart = lazy(() => import('../components/WeeklyChart'));
const metrics = [
  { key: 'protein', name: 'Protein', unit: 'g', goal: 50, Icon: Beef },
  { key: 'carbs', name: 'Carbs', unit: 'g', goal: 275, Icon: Wheat },
  { key: 'fat', name: 'Fats', unit: 'g', goal: 65, Icon: Nut },
  { key: 'water', name: 'Water intake', unit: 'ml', goal: 2000, Icon: Droplet },
];

function daysEnding(date) {
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(`${date}T12:00`);
    day.setDate(day.getDate() + index - 6);
    return { date: dateKey(day), label: day.toLocaleDateString(undefined, { weekday: 'short' }) };
  });
}

const MotionLink = motion.create(Link);

function EnergyRing({ calories, goal, ready, personal, expanded, onToggle }) {
  const reduced = useReducedMotion();
  const fraction = Math.min(1, calories / goal);
  const target = useMotionValue(reduced ? fraction : 0);
  const animated = useSpring(target, { stiffness: 108, damping: 21, mass: .9 });
  const tip = useTransform(animated, [0, 1], [0, 360]);
  useEffect(() => {
    if (reduced) animated.jump(fraction);
    target.set(fraction);
  }, [fraction, target, animated, reduced]);
  const over = calories > goal;
  return <motion.button type="button" className="fuel-ring" aria-expanded={expanded} onClick={onToggle}
    aria-label={ready ? whole.format(calories) + ' of ' + whole.format(goal) + ' daily calories, show breakdown' : 'Daily calories'}
    whileTap={reduced ? undefined : { scale: .97 }} transition={spring}>
    <svg viewBox="0 0 180 180" aria-hidden="true">
      <defs>
        <linearGradient id="fuel-energy" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={over ? '#ffb349' : '#46b9ee'} />
          <stop offset=".5" stopColor={over ? '#ff795c' : '#27ca9b'} />
          <stop offset="1" stopColor={over ? '#dd5356' : '#128166'} />
        </linearGradient>
      </defs>
      <circle cx="90" cy="90" r="76" stroke="#e5f2f2" />
      {ready && calories > 0 && <>
        <g transform="rotate(-90 90 90)">
          <motion.circle cx="90" cy="90" r="76" stroke="url(#fuel-energy)" strokeLinecap="round" style={{ pathLength: reduced ? fraction : animated }} />
        </g>
        <motion.g style={{ rotate: reduced ? fraction * 360 : tip, transformOrigin: '90px 90px', transformBox: 'view-box' }}>
          <circle cx="90" cy="14" r="14" fill={over ? '#ff9a6766' : '#39d6b855'} />
          <circle cx="90" cy="14" r="7" fill={over ? '#ef7851' : '#1ab394'} stroke="white" strokeWidth="3" />
        </motion.g>
      </>}
    </svg>
    <span className="ring-flame"><FoodSticker name="fire" /></span>
    <strong>{ready ? <Tech counter>{whole.format(calories)}</Tech> : '—'}</strong>
    <span>of {whole.format(goal)} kcal</span>
    <small>{ready && over ? whole.format(calories - goal) + ' kcal over' : personal ? 'Daily goal' : 'Daily reference'}</small>
  </motion.button>;
}

export default function Dashboard() {
  const { user, workspaceCache } = useAuth();
  const { state } = useLocation();
  const today = useToday();
  const [picked, setDate] = useState(state?.loggedDate === today ? null : state?.loggedDate);
  const date = picked || today;
  const [detail, setDetail] = useState(null);
  const [streak, setStreak] = useState(null);
  const [saving, setSaving] = useState(false);
  const [splash, setSplash] = useState(0);
  const [waterError, setWaterError] = useState('');
  const waterRipple = useRef(null);
  const waterControls = useRef(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (detail !== 'water') return;
    const frame = requestAnimationFrame(() => {
      waterControls.current?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [detail, reduced]);
  useEffect(() => {
    const controller = new AbortController();
    api.get('/consumption/profile', { signal: controller.signal, params: { date: today } })
      .then(({ data }) => { if (!controller.signal.aborted) setStreak(data.streak); }).catch(() => {});
    return () => controller.abort();
  }, [today]);
  const [data, setData] = useState(() => {
    const cached = workspaceCache.current.get(date);
    return cached && Date.now() - cached.time < 60000 ? cached.data : null;
  });
  const [refreshing, setRefreshing] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const cached = workspaceCache.current.get(date);
    if (cached && Date.now() - cached.time < 60000) setData(cached.data);
    setRefreshing(true);
    setError(false);
    const config = { signal: controller.signal };
    Promise.all([api.get('/daily-intake', { ...config, params: { from: daysEnding(date)[0].date, to: date } }), getAll('/consumption', { ...config, params: { date } })])
      .then(([intake, meals]) => {
        if (controller.signal.aborted) return;
        const next = { date, intake: intake.data, meals: meals.data };
        workspaceCache.current.set(date, { data: next, time: Date.now() });
        if (workspaceCache.current.size > 8) workspaceCache.current.delete(workspaceCache.current.keys().next().value);
        setData(next);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setRefreshing(false); });
    return () => controller.abort();
  }, [date, attempt, workspaceCache]);

  const selected = new Date(`${date}T12:00`);
  const dateLabel = date === today ? 'Today' : selected.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const activeData = data?.date === date ? data : null;
  const intake = activeData?.intake.find(item => item.date === date);
  const meals = activeData?.meals || [];
  const week = daysEnding(date).map(day => {
    const match = activeData?.intake.find(item => item.date === day.date);
    return { ...day, calories: Math.round(match?.total_calories || 0) };
  });
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = (user?.displayName || user?.name?.first || '').trim().split(/\s+/)[0];
  const calorieGoal = user?.calorieGoal ?? 2000;

  function moveDate(step) {
    setSplash(0);
    const next = new Date(selected);
    next.setDate(next.getDate() + step);
    setError(false);
    setWaterError('');
    setDate(dateKey(next) === today ? null : dateKey(next));
  }

  const water = intake?.water_ml ?? 0;
  const calories = intake?.total_calories ?? 0;
  const incompleteCarbs = meals.some(meal => meal.carbs_unknown);
  const selectedMetric = detail === 'calories' ? { name: 'Calories', unit: 'kcal' } : metrics.find(metric => metric.key === detail);
  const logLink = '/log-food?date=' + date;
  const scanLink = '/log-food?scan=1&date=' + date;

  function waterButton(delta) {
    return {
      onPointerEnter: event => {
        if (event.pointerType !== 'touch' && !event.currentTarget.disabled) waterRipple.current?.(Math.sign(delta), 2.8);
      },
      onClick: () => changeWater(delta),
    };
  }

  async function changeWater(delta) {
    if (saving || !activeData) return;
    waterRipple.current?.(Math.sign(delta), 5);
    setSaving(true);
    setWaterError('');
    try {
      const { data: result } = await api.put('/daily-intake/water', { date, water_ml: Math.max(0, water + delta) });
      if (delta > 0) setSplash(previous => previous + 1);
      workspaceCache.current.delete(date);
      setData(previous => previous?.date !== date ? previous : {
        ...previous, intake: [...previous.intake.filter(item => item.date !== date), { ...intake, date, water_ml: result.water_ml }],
      });
    } catch { setDetail('water'); setWaterError('Couldn’t save your water intake. Try again.'); }
    finally { setSaving(false); }
  }

  return <div className="page sky-tab sky-overview">
    <SkyHeader title={firstName ? Array.from(firstName).slice(0, 18).join('') : 'Overview'} eyebrow={greeting + (firstName ? ',' : '')}
      badge={<><Flame size={15} fill="#ffac45" color="#d45617" />{streak == null ? 'Daily overview' : streak + ' day streak'}</>} />
    {state?.loggedDate === date && <div className="save-notice" role="status"><CircleCheck size={18} />
      {state.savedToLibrary ? 'Meal logged and saved to your Food Library.' : 'Meal added to your food log.'}
    </div>}
    <section className="tab-card fuel-card" aria-labelledby="fuel-heading">
      <div className="tab-head"><h2 id="fuel-heading"><span className="fuel-sprout"><FoodSticker name="avocado" /></span>Daily nutrition</h2>
        <div className="fuel-day">
          <motion.button type="button" disabled={saving} onClick={() => moveDate(-1)} aria-label="Previous day"
            whileTap={reduced ? undefined : { scale: .8, x: -2 }} transition={spring}><ChevronLeft size={17} /></motion.button>
          <motion.button className="fuel-today" key={date} disabled={saving || date === today}
            aria-label={date === today ? 'Today' : 'Return to today'}
            onClick={() => { setDate(null); setSplash(0); setWaterError(''); setError(false); }} initial={reduced ? false : { y: 3, opacity: .65 }}
            animate={{ y: 0, opacity: 1 }} transition={spring}><CalendarDays size={15} />{dateLabel}</motion.button>
          <motion.button type="button" onClick={() => moveDate(1)} disabled={date >= today || saving} aria-label="Next day"
            whileTap={reduced ? undefined : { scale: .8, x: 2 }} transition={spring}><ChevronRight size={17} /></motion.button>
        </div>
      </div>
      {error && <div className="alert-box alert-error" role="alert">Nutrition data couldn’t load. <button className="text-button" onClick={() => setAttempt(attempt + 1)}>Try again</button></div>}
      <div className="fuel-grid" aria-busy={refreshing}>
        <EnergyRing calories={calories} goal={calorieGoal} ready={!!activeData} personal={!!user?.calorieGoal}
          expanded={detail === 'calories'} onToggle={() => setDetail(detail === 'calories' ? null : 'calories')} />
        <div className="fuel-metrics">
          {metrics.map(({ key, name, unit, goal: reference, Icon }) => {
            const goal = user?.macroGoals?.[key] ?? reference;
            const value = key === 'water' ? water : intake?.['total_' + key] || 0;
            const progress = Math.min(1, value / goal);
            return <div key={key} className="fuel-cell">
              <motion.button type="button" className={'fuel-tile tap-card fuel-' + key}
              whileTap={reduced ? undefined : { scale: .95 }} transition={spring}
              aria-expanded={detail === key} onClick={() => setDetail(detail === key ? null : key)}>
              {key === 'water' && <LiquidWater progress={progress} rippleRef={waterRipple} />}
              <span className="fuel-label"><Icon size={16} />{name}</span>
              <span className="fuel-total"><strong>{activeData ? <Tech counter key={value}>{key === 'carbs' && incompleteCarbs ? '≥' + number.format(value) : number.format(value)}</Tech> : '—'}</strong> / {whole.format(goal)} {unit}</span>
              <span className="fuel-rail"><motion.span initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: progress }}
                transition={reduced ? { duration: 0 } : spring} /></span>
            </motion.button>
            {key === 'water' && <>
              <motion.button disabled={saving || !activeData || refreshing} className="water-quick" aria-label="Quick add 250 ml of water"
                {...waterButton(250)} whileTap={reduced ? undefined : { scale: .76, rotate: 25 }} transition={spring}>
                <Plus size={16} strokeWidth={2.8} />
              </motion.button>
              {splash > 0 && !reduced && <motion.span className="water-splash" key={splash} aria-hidden="true"
                initial={{ opacity: 0, y: 0, scale: .85 }} animate={{ opacity: [0,1,1,0], y: -19, scale: 1.05 }}
                transition={{ duration: .82 }}>+250 ml</motion.span>}
            </>}
            </div>;
          })}
        </div>
      </div>
      {selectedMetric && <motion.div key={detail} className="metric-detail" ref={waterControls}
        initial={reduced ? false : { y: -4, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={spring}>
        {detail === 'water' ? <>
          <div className="water-controls">
            <button aria-label="Remove 250 ml" disabled={saving || !activeData || refreshing || !water} {...waterButton(-250)}><Minus size={18} /></button>
            <span aria-live="polite">{saving ? 'Saving…' : whole.format(water) + ' ml logged'}</span>
            <button aria-label="Add 250 ml" disabled={saving || !activeData || refreshing} {...waterButton(250)}><Plus size={16} />250 ml</button>
          </div>
          {waterError && <p role="alert">{waterError}</p>}
        </> : <>
          <strong>{selectedMetric.name} by meal</strong>
          {detail === 'carbs' && incompleteCarbs && <p>Only recorded carbs are included in the total.</p>}
          {meals.length ? meals.map(meal => <div key={meal.record_id}><span>{meal.display_name}</span>
            <b>{detail === 'carbs' && meal.carbs_unknown ? 'Unknown' : number.format(meal.nutrients[detail]) + ' ' + selectedMetric.unit}</b></div>)
            : <p>No meals logged for this day.</p>}
          <Link className="inline-link" to="/profile/health" state={{ from: 'overview' }}>Edit daily targets</Link>
        </>}
      </motion.div>}
      <MotionLink className="btn btn-primary fuel-scan" to={scanLink} transition={spring}
        whileHover={reduced ? undefined : { y: -2 }} whileTap={reduced ? undefined : { scale: .97 }}>
        <Camera size={20} /> Scan Meal
      </MotionLink>
    </section>
    <div className="overview-pair">
      <section className="meal-reel">
        <div className="tab-head"><h2>{date === today ? 'Today’s Meal Highlights' : 'Meal Highlights'}</h2><Link className="inline-link" to={logLink}>View food log</Link></div>
        {meals.length ? <div className="reel-track">
          {meals.slice(0, 8).map(meal => <Link key={meal.record_id} className="reel-item" to={logLink + '&entry=' + encodeURIComponent(meal.record_id)}>
            <span className="reel-photo"><FoodArt id={meal.photo_id} name={meal.display_name} /></span>
            <strong>{meal.display_name}</strong><small>{whole.format(meal.nutrients.calories)} kcal · {mealTime(meal.date, meal.time)}</small>
          </Link>)}
        </div> : <div className="tab-card tab-empty"><Utensils size={24} />
          <strong>{activeData ? 'No meals logged yet' : error ? 'Meals unavailable' : 'Loading meals…'}</strong>
          {activeData && <Link to="/food-products" className="inline-link">Choose from Food Library</Link>}
        </div>}
      </section>
      <section className="card insights-card">
          <div className="section-heading"><div><h2>Calorie trend</h2><p>Daily intake over 7 days</p></div></div>
          <div className="weekly-chart" role="img" aria-label={activeData ? week.map(day => `${day.label} ${day.calories} kcal`).join(', ') : 'Calorie trend unavailable'}>
            <Suspense fallback={<ShimmerSkeleton className="weekly-chart" label="Loading calorie chart" />}><WeeklyChart week={week} date={date} /></Suspense>
          </div>
        </section>
    </div>
  </div>;
}
