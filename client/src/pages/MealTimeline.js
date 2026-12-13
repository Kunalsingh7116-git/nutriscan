import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Plus, Trash2, Utensils } from 'lucide-react';
import api from '../utils/api';
import { dateKey, logDate, mealTime } from '../utils/mealDate';
import { getAll } from '../utils/paginatedApi';
import { useAuth } from '../context/AuthContext';
import useReducedMotion from '../hooks/useReducedMotion';
import { FoodArt, NutrientPills, PillRow, SkyHeader, spring, Tech, useToday, whole } from '../components/TabKit';
import './MealTimeline.css';

const types = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
function mealType(item) {
  if (item.meal_type) return item.meal_type;
  const hour = Number(item.time?.split(':')[0]);
  if (hour >= 5 && hour < 11) return 'Breakfast';
  if (hour >= 11 && hour < 16) return 'Lunch';
  if (hour >= 18 && hour < 23) return 'Dinner';
  return 'Snacks';
}

function shift(date, steps) {
  const day = new Date(date + 'T12:00');
  day.setDate(day.getDate() + steps);
  return dateKey(day);
}

function DayStrip({ date, today, select }) {
  const last = date > shift(today, -3) ? today : shift(date, 3);
  const days = Array.from({ length: 7 }, (_, index) => {
    const value = shift(last, index - 6);
    const stamp = new Date(value + 'T12:00');
    return { value, description: stamp.toLocaleDateString(undefined, { dateStyle: 'full' }),
      label: <><small>{stamp.toLocaleDateString(undefined, { weekday: 'short' })}</small>{stamp.getDate()}</> };
  });
  return <section className="tab-card log-calendar" aria-label="Food log dates">
    <div className="tab-head">
      <label className="pick-log-day"><CalendarDays size={17} />
        {new Date(date + 'T12:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        <ChevronDown size={15} /><input aria-label="Choose food log date" type="date" max={today} value={date}
          onChange={event => { if (event.target.value) select(logDate(event.target.value)); }} /></label>
      <div className="week-controls">
        <button aria-label="Previous week" onClick={() => select(shift(date, -7))}><ChevronLeft size={17} /></button>
        <button disabled={date === today} onClick={() => select(today)}>Today</button>
        <button aria-label="Next week" disabled={date === today} onClick={() => select(shift(date, 7) > today ? today : shift(date, 7))}><ChevronRight size={17} /></button>
      </div>
    </div>
    <PillRow className="day-strip" label="Select day" value={date} options={days} onChange={select} />
  </section>;
}

function MealCard({ item, active, onChange, onRemove }) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const card = useRef(null);
  const n = item.nutrients;
  useEffect(() => {
    if (active) card.current?.scrollIntoView({ block: 'center' });
  }, [active]);
  async function update(type) {
    if (busy || (!type && !window.confirm('Remove this meal from your food log?'))) return;
    setBusy(true);
    setError('');
    const url = '/consumption/' + encodeURIComponent(item.record_id);
    try {
      if (type) {
        await api.patch(url + '/type', { meal_type: type });
        onChange(item.record_id, type);
      } else {
        await api.delete(url);
        onRemove(item.record_id);
      }
    } catch { setError('Couldn’t update this meal. Try again.'); }
    finally { setBusy(false); }
  }
  return <motion.li className="tab-card tap-card log-entry" ref={card}
    layout={reduced ? false : 'position'} transition={spring}>
    <button type="button" className="log-summary" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="log-thumb"><FoodArt id={item.photo_id} name={item.display_name} /></span>
      <span className="log-copy">
        <span className="log-stamp">{mealType(item)} · <time dateTime={item.date + 'T' + item.time}>{mealTime(item.date, item.time)}</time></span>
        <strong>{item.display_name}</strong>
        <span className="log-energy">{whole.format(n.calories)} kcal {n.protein >= 15 && <span className="tab-chip chip-green">High Protein</span>}</span>
        <NutrientPills values={n} unknownCarbs={item.carbs_unknown} />
      </span>
      <motion.span animate={{ rotate: open ? 180 : 0 }} transition={reduced ? { duration: 0 } : spring}><ChevronDown size={18} /></motion.span>
    </button>
    <AnimatePresence initial={false} mode="popLayout">
      {open && <motion.div className="log-disclosure" key="details"
        initial={reduced ? false : { y: -8, scaleY: .92, opacity: 0 }}
        animate={{ y: 0, scaleY: 1, opacity: 1 }} exit={{ y: -6, scaleY: .93, opacity: 0 }}
        transition={reduced ? { duration: 0 } : { ...spring, opacity: { duration: .12 } }}>
        <div>
          <NutrientPills extrasOnly values={n} />
          {item.carbs_unknown && <p className="tab-note">Carbs weren’t recorded for this product.</p>}
          {item.meal_items?.map((part, index) => <p className="log-part" key={index}>{part.name} · {part.grams} g <b>{whole.format(part.calories)} kcal</b></p>)}
          {item.product_id && <p className="tab-note">{item.quantity} serving{item.quantity === 1 ? '' : 's'}</p>}
          <div className="log-tools">
            <select aria-label={'Meal type for ' + item.display_name} value={mealType(item)} disabled={busy} onChange={event => update(event.target.value)}>
              {types.map(type => <option key={type}>{type}</option>)}
            </select>
            <button className="icon-button" aria-label={'Remove ' + item.display_name} disabled={busy} onClick={() => update(null)}><Trash2 size={16} /></button>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
      </motion.div>}
    </AnimatePresence>
  </motion.li>;
}

export default function MealTimeline() {
  const [params, setParams] = useSearchParams();
  const today = useToday();
  const date = logDate(params.get('date'), today);
  const [filter, setFilter] = useState('All');
  const [data, setData] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const { workspaceCache } = useAuth();
  const reduced = useReducedMotion();
  useEffect(() => {
    const controller = new AbortController();
    getAll('/consumption', { params: { date }, signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData({ date, meals: result.data }); })
      .catch(() => { if (!controller.signal.aborted) setData({ date, error: true }); });
    return () => controller.abort();
  }, [date, attempt]);

  const day = data?.date === date ? data : null;
  const meals = day?.meals || [];
  const shown = meals.filter(item => filter === 'All' || mealType(item) === filter);
  const total = meals.reduce((sum, item) => sum + item.nutrients.calories, 0);
  const scan = '/log-food?scan=1&date=' + date;
  function change(id, type) {
    workspaceCache.current.clear();
    setData(prev => prev?.date !== date ? prev : { date, meals: type
      ? prev.meals.map(meal => meal.record_id === id ? { ...meal, meal_type: type } : meal)
      : prev.meals.filter(meal => meal.record_id !== id) });
  }

  return <div className="page sky-tab meal-timeline">
    <SkyHeader title="Food Log" badge={<><Utensils size={14} />{day?.meals ? <><Tech counter>{whole.format(total)}</Tech> kcal logged</> : 'Meal history'}</>} />
    <DayStrip date={date} today={today} select={day => setParams(day === today ? {} : { date: day }, { replace: true })} />
    <PillRow label="Meal filters" options={['All', ...types]} value={filter} onChange={setFilter} />
    <div className="tab-head">
      <h2>{date === today ? 'Today’s meals' : new Date(date + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</h2>
      <Link className="inline-link" to={'/log-food/manual?date=' + date}>Log manually</Link>
    </div>
    {!day ? <p role="status" className="loading">Loading meals…</p>
      : day.error ? <div className="tab-card tab-empty" role="alert">Couldn’t load meals.
        <button className="btn btn-outline" onClick={() => { setData(null); setAttempt(attempt + 1); }}>Try again</button>
      </div> : !shown.length ? <div className="tab-card tab-empty">
        <Utensils size={26} /><strong>{filter === 'All' ? 'No meals logged yet' : 'No entries for ' + filter.toLowerCase()}</strong>
        <Link to={scan} className="inline-link">Take or upload a photo</Link>
      </div> : <LayoutGroup><ul className="log-list">
        {shown.map(item => <MealCard key={item.record_id} item={item} active={item.record_id === params.get('entry')} onChange={change} onRemove={change} />)}
      </ul></LayoutGroup>}
    <motion.div className="log-floating" initial={reduced ? false : { scale: .85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
      transition={spring} whileTap={reduced ? undefined : { scale: .93 }}>
      <Link className="btn btn-primary" to={scan}><Plus size={21} />Log Food</Link>
    </motion.div>
  </div>;
}
