import RouteLoading from '../components/RouteLoading';
import Calendar, { DateSlide, useMealDays } from '../components/Calendar';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { ChevronDown, ChevronLeft, ChevronRight, Plus, Utensils } from 'lucide-react';
import api from '../utils/api';
import { dateKey, logDate, mealTime } from '../utils/mealDate';
import { getAll } from '../utils/paginatedApi';
import MealActions, { types } from '../components/MealActions';
import useReducedMotion from '../hooks/useReducedMotion';
import { FoodArt, NutrientPills, PillRow, SkyHeader, spring, Tech, useToday, whole } from '../components/TabKit';
import './MealTimeline.css';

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

function DayStrip({ date, today, select, logged }) {
  // Keep seven-day pages anchored to today so a swipe never repeats part of the last week.
  const distance = Math.round((Date.parse(today) - Date.parse(date)) / 86400000);
  const last = shift(today, -7 * Math.floor(distance / 7));
  const reduced = useReducedMotion();
  const tap = reduced ? undefined : { scale: .84 };
  function moveMonth(step) {
    const current = new Date(date + 'T12:00');
    const next = new Date(current);
    next.setMonth(current.getMonth() + step + 1, 0);
    next.setDate(Math.min(next.getDate(), current.getDate()));
    select(dateKey(next) > today ? today : dateKey(next));
  }
  const dots = useMealDays(shift(last, -6).slice(0, 7), last.slice(0, 7));
  if (logged !== undefined) {
    if (logged) dots.add(date);
    else dots.delete(date);
  }
  function moveWeek(direction) {
    const next = shift(date, direction * 7);
    select(next > today ? today : next);
  }
  const days = Array.from({ length: 7 }, (_, index) => {
    const value = shift(last, index - 6);
    const stamp = new Date(value + 'T12:00');
    return { value, description: stamp.toLocaleDateString(undefined, { dateStyle: 'full' }),
      label: <><small>{stamp.toLocaleDateString(undefined, { weekday: 'short' })}</small>{stamp.getDate()}{dots.has(value) && <i className="logged-dot" />}</> };
  });
  return <section className="tab-card log-calendar" aria-label="Food log dates">
    <div className="tab-head">
      <div className="log-month">
        <motion.button type="button" aria-label="Previous month" whileTap={tap} transition={spring}
          onClick={() => moveMonth(-1)}><ChevronLeft size={17} /></motion.button>
        <Calendar className="pick-log-day" label="Choose food log date" value={date} onChange={select}>
          {new Date(date + 'T12:00').toLocaleDateString('en', { month: 'long', year: 'numeric' })}
        </Calendar>
        <motion.button type="button" aria-label="Next month" disabled={date.slice(0, 7) === today.slice(0, 7)}
          whileTap={tap} transition={spring} onClick={() => moveMonth(1)}><ChevronRight size={17} /></motion.button>
      </div>
      <div className="week-controls">
        <button aria-label="Previous week" onClick={() => moveWeek(-1)}><ChevronLeft size={17} /></button>
        <button disabled={date === today} onClick={() => select(today)}>Today</button>
        <button aria-label="Next week" disabled={date === today} onClick={() => moveWeek(1)}><ChevronRight size={17} /></button>
      </div>
    </div>
    <DateSlide page={last} onStep={moveWeek}>
      <PillRow className="day-strip" label="Select day" value={date} options={days} onChange={select} />
    </DateSlide>
  </section>;
}

function MealCard({ item, active, onChange, onRemove }) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(active);
  const card = useRef(null);
  const n = item.nutrients;
  useEffect(() => {
    if (active) card.current?.scrollIntoView({ block: 'center' });
  }, [active]);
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
            <MealActions item={item} category={mealType(item)} onChanged={onChange} onRemoved={onRemove} />
          </div>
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
    setData(prev => prev?.date !== date ? prev : { date, meals: type
      ? prev.meals.map(meal => meal.record_id === id ? { ...meal, meal_type: type } : meal)
      : prev.meals.filter(meal => meal.record_id !== id) });
  }

  return <div className="page sky-tab meal-timeline">
    <SkyHeader title="Food Log" badge={<><Utensils size={14} />{day?.meals ? <><Tech counter>{whole.format(total)}</Tech> kcal logged</> : 'Meal history'}</>} />
    <DayStrip logged={day?.meals?.length} date={date} today={today} select={day => setParams(day === today ? {} : { date: day }, { replace: true })} />
    <PillRow label="Meal filters" options={['All', ...types]} value={filter} onChange={setFilter} />
    <div className="tab-head">
      <h2>{date === today ? 'Today’s meals' : new Date(date + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</h2>
      <Link className="inline-link" to={'/log-food/manual?date=' + date}>Log manually</Link>
    </div>
    {!day ? <RouteLoading />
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
