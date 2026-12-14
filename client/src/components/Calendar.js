import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { motion } from 'motion/react';
import { spring, useToday } from './TabKit';
import useReducedMotion from '../hooks/useReducedMotion';
import { dateKey } from '../utils/mealDate';
import api from '../utils/api';
import './Calendar.css';

function CalendarPanel({ anchor, value, today, onPick, close, marked }) {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  const [month, setMonth] = useState((value || today).slice(0, 7));
  const [meals, setMeals] = useState([]);
  const day = new Date(month + '-01T12:00');
  const count = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
  const dots = new Set(marked || meals);
  function move(step) {
    const next = new Date(day);
    next.setMonth(next.getMonth() + step);
    setMonth(dateKey(next).slice(0, 7));
  }

  useEffect(() => {
    if (marked) return;
    const controller = new AbortController();
    api.get('/consumption/days', { params: { month }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted && Array.isArray(data)) setMeals(data); })
      .catch(() => { /* A failed dot lookup must not block date selection. */ });
    return () => controller.abort();
  }, [month, marked]);

  useLayoutEffect(() => {
    const el = ref.current;
    const trigger = anchor.current;
    el.showModal();
    const place = () => {
      const rect = trigger.getBoundingClientRect();
      const top = rect.bottom + 8;
      const height = el.offsetHeight;
      const above = rect.top - height - 8;
      const y = top + height < window.innerHeight - 10 ? top : above >= 10 ? above : window.innerHeight - height - 12;
      el.style.top = Math.max(10, y) + 'px';
      el.style.left = Math.max(10, Math.min(window.innerWidth - el.offsetWidth - 10,
        rect.left + (rect.width - el.offsetWidth) / 2)) + 'px';
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(el);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      el.close();
      trigger.focus({ preventScroll: true });
    };
  }, [anchor]);

  const tap = reduced ? undefined : { scale: .84 };
  return <dialog className="ns-calendar" ref={ref} aria-label="Choose a date" onCancel={close}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <motion.div initial={reduced ? false : { y: -9, scale: .93, opacity: 0 }}
      animate={{ y: 0, scale: 1, opacity: 1 }} transition={spring}>
      <header>
        <motion.button type="button" aria-label="Previous month" disabled={month === '0001-01'}
          onClick={() => move(-1)} whileTap={tap} transition={spring}><ChevronLeft size={19} /></motion.button>
        <strong aria-live="polite">{day.toLocaleDateString('en', { month: 'long', year: 'numeric' })}</strong>
        <motion.button type="button" aria-label="Next month" disabled={month >= today.slice(0, 7)}
          onClick={() => move(1)} whileTap={tap} transition={spring}><ChevronRight size={19} /></motion.button>
        <button type="button" aria-label="Close calendar" onClick={close}><X size={16} /></button>
      </header>
      <motion.div key={month} className="ns-month" initial={reduced ? false : { x: 6, opacity: .55 }}
        animate={{ x: 0, opacity: 1 }} transition={spring}>
        {['Mo','Tu','We','Th','Fr','Sa','Su'].map(label => <small key={label}>{label}</small>)}
        {Array.from({ length: count }, (_, i) => {
          const key = month + '-' + String(i + 1).padStart(2, '0');
          const dot = dots.has(key);
          return <motion.button type="button" key={key} data-day={key}
            style={i ? undefined : { gridColumnStart: (day.getDay() + 6) % 7 + 1 }}
            disabled={key > today} aria-pressed={key === value} aria-current={key === today ? 'date' : undefined}
            aria-label={key + (dot ? marked ? ', alerts' : ', meals logged' : '')} whileTap={tap}
            transition={spring} onClick={() => onPick(key)}>{i + 1}{dot && <i />}</motion.button>;
        })}
      </motion.div>
      <footer><span>● {marked ? 'Alerts' : 'Meals logged'}</span>
        {marked && <button type="button" onClick={() => onPick('')}>All dates</button>}
        <button type="button" onClick={() => onPick(today)}>Today</button>
      </footer>
    </motion.div>
  </dialog>;
}

export default function Calendar({ value, onChange, marked, label, children, disabled, id, className = '' }) {
  const [open, setOpen] = useState(false);
  const today = useToday();
  const anchor = useRef(null);
  const reduced = useReducedMotion();
  const close = () => setOpen(false);
  return <>
    <motion.button id={id} type="button" className={'ns-date-trigger ' + className}
      disabled={disabled} aria-label={label} aria-haspopup="dialog" aria-expanded={open} ref={anchor}
      whileTap={reduced ? undefined : { scale: .92 }} transition={spring} onClick={() => setOpen(true)}>
      <CalendarDays size={16} aria-hidden="true" />{children}
    </motion.button>
    {open && createPortal(<CalendarPanel anchor={anchor} today={today} value={value} marked={marked}
      close={close} onPick={key => { close(); onChange(key); }} />, document.body)}
  </>;
}
