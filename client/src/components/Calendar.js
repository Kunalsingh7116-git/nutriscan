import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { spring, useToday } from './TabKit';
import useReducedMotion from '../hooks/useReducedMotion';
import { dateKey } from '../utils/mealDate';
import api from '../utils/api';
import './Calendar.css';

export function useMealDays(first, last = first) {
  const [days, setDays] = useState([]);
  useEffect(() => {
    if (!first) return;
    const controller = new AbortController();
    const months = first === last ? [first] : [first, last];
    Promise.all(months.map(month => api.get('/consumption/days', { params: { month }, signal: controller.signal })))
      .then(results => {
        if (!controller.signal.aborted) setDays(results.flatMap(({ data }) => Array.isArray(data) ? data : []));
      })
      .catch(() => { /* Selection still works offline. */ });
    return () => controller.abort();
  }, [first, last]);
  return new Set(days);
}

const slide = {
  enter: direction => ({ x: direction * 72 + '%', opacity: 0 }),
  center: { x: 0, opacity: 1 },
  leave: direction => ({ x: direction * -72 + '%', opacity: 0 }),
};

function DatePage({ children, direction }) {
  const present = useIsPresent();
  return <motion.div className="date-page" aria-hidden={!present || undefined} inert={present ? undefined : ''}
    variants={slide} custom={direction} initial="enter" animate="center" exit="leave"
    transition={{ ...spring, opacity: { duration: .15 } }}>{children}</motion.div>;
}

export function DateSlide({ page, onStep, children }) {
  const reduced = useReducedMotion();
  const previous = useRef(page);
  const start = useRef(null);
  const swiped = useRef(false);
  const direction = page >= previous.current ? 1 : -1;
  useLayoutEffect(() => { previous.current = page; }, [page]);
  return <div className="date-viewport"
    onPointerDownCapture={event => {
      swiped.current = false;
      start.current = event.isPrimary ? { x: event.clientX, y: event.clientY } : null;
    }}
    onPointerCancel={() => { start.current = null; }}
    onPointerUpCapture={event => {
      if (!start.current || !event.isPrimary) return;
      const dx = event.clientX - start.current.x;
      const dy = event.clientY - start.current.y;
      start.current = null;
      if (Math.abs(dx) > Math.max(34, Math.abs(dy) * 1.4)) {
        swiped.current = true;
        onStep(dx < 0 ? 1 : -1);
      }
    }}
    onClickCapture={event => {
      if (swiped.current && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      }
    }}>
    {reduced ? children : <AnimatePresence initial={false} custom={direction}>
      <DatePage key={page} direction={direction}>{children}</DatePage>
    </AnimatePresence>}
  </div>;
}

function CalendarPanel({ anchor, value, today, onPick, close, marked }) {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  const [month, setMonth] = useState((value || today).slice(0, 7));
  const meals = useMealDays(marked ? null : month);
  const day = new Date(month + '-01T12:00');
  const count = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
  const dots = new Set(marked || meals);
  function move(step) {
    if ((step > 0 && month >= today.slice(0, 7)) || (step < 0 && month === '0001-01')) return;
    const next = new Date(day);
    next.setMonth(next.getMonth() + step);
    setMonth(dateKey(next).slice(0, 7));
  }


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
        <div className="month-capsule">
        <motion.button type="button" aria-label="Previous month" disabled={month === '0001-01'}
          onClick={() => move(-1)} whileTap={tap} transition={spring}><ChevronLeft size={19} /></motion.button>
        <strong aria-live="polite">{day.toLocaleDateString('en', { month: 'long', year: 'numeric' })}</strong>
        <motion.button type="button" aria-label="Next month" disabled={month >= today.slice(0, 7)}
          onClick={() => move(1)} whileTap={tap} transition={spring}><ChevronRight size={19} /></motion.button>
        </div>
        <button type="button" aria-label="Close calendar" onClick={close}><X size={16} /></button>
      </header>
      <DateSlide page={month} onStep={move}>
      <div className="ns-month">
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
      </div>
      </DateSlide>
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
