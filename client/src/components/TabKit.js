import { memo, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import { Sky, FoodSticker } from './ProfileSky';
import StoredMealPhoto from './StoredMealPhoto';
import TechText from './ui/TechText';
import useReducedMotion from '../hooks/useReducedMotion';
import { dateKey } from '../utils/mealDate';
import './TabKit.css';

export { FoodSticker };
export const spring = { type: 'spring', stiffness: 390, damping: 28, mass: .8 };
export const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
export const whole = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

export function useToday() {
  const [today, setToday] = useState(() => dateKey());
  useEffect(() => {
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const refresh = () => setToday(dateKey());
    const timer = setTimeout(refresh, Math.max(1, midnight - Date.now()));
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [today]);
  return today;
}

export const Tech = memo(function Tech({ children, counter = false }) {
  const reduced = useReducedMotion();
  const text = String(children);
  const canDraw = !reduced && typeof ResizeObserver === 'function' && typeof IntersectionObserver === 'function'
    && typeof window.CanvasRenderingContext2D === 'function' && text.length < 32;
  if (!canDraw) return <span>{text}</span>;
  return <span className="tab-tech">
    <span className="tech-label">{text}</span>
    <TechText key={text} text={text} fontWeight={800} fontSize={64} letterSpacing={-.04} selection={false} labels={false}
      specks={0} reach={counter ? 24 : 48} strokeWidth={1} dashLength={3} dashGap={1.5} draggable={false}
      intro={counter ? 'assemble' : 'type'} introDuration={counter ? .42 : .58} sweep={false} bounce={.18} />
  </span>;
});

export function SkyTitle({ title }) {
  // Let long titles wrap at a phrase boundary instead of shrinking an entire canvas to phone width.
  const split = typeof title === 'string' && title.length > 16 ? title.indexOf(' ', Math.floor(title.length / 2) - 2) : -1;
  if (split < 0) return <Tech>{title}</Tech>;
  return <><Tech>{title.slice(0, split)}</Tech>{' '}<Tech>{title.slice(split + 1)}</Tech></>;
}

export function SkyHeader({ title, eyebrow, badge, children, headingRef }) {
  return <Sky className="tab-sky">
    <div className="tab-intro">
      {eyebrow && <p><Tech>{eyebrow}</Tech></p>}
      <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined} data-focus-target={headingRef ? true : undefined}><SkyTitle title={title} /></h1>
      {badge && <div className="sky-badge">{badge}</div>}
    </div>
    {children}
  </Sky>;
}

export function BackHeader({ title, back, backLabel, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return <SkyHeader title={title} headingRef={ref} badge={
    <Link className="cloud-back" to={back} aria-label={backLabel}><ArrowLeft size={14} />Back</Link>
  }>{children}</SkyHeader>;
}

export function PillRow({ label, options, value, onChange, className = '' }) {
  const id = useId();
  const reduced = useReducedMotion();
  return <motion.div role="group" aria-label={label} className={'tab-pills ' + className} layoutScroll>
    {options.map(option => {
      const key = option.value ?? option;
      const active = value === key;
      return <motion.button key={key} aria-label={option.description} type="button" aria-pressed={active}
        whileTap={reduced ? undefined : { scale: .94 }} transition={spring}
        onClick={event => {
          if (active) return;
          const button = event.currentTarget;
          const strip = button.parentElement;
          if (strip.scrollWidth > strip.clientWidth) {
            strip.scrollTo({ left: button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2, behavior: reduced ? 'instant' : 'smooth' });
          }
          onChange(key);
        }}>
        {active && <motion.span className="pill-fill" aria-hidden="true" initial={false}
          layoutId={reduced ? undefined : id} transition={spring} />}
        <span>{option.label ?? option}</span>
      </motion.button>;
    })}
  </motion.div>;
}

function artFor(name) {
  if (/berry|fruit|apple|sweet|mango|yogurt|milk|shake|juice|drink/i.test(name)) return 'berry';
  if (/salad|avocado|veg|green|sprout|toast|sandwich/i.test(name)) return 'avocado';
  if (/chili|chilli|tikka|spic|grill|tandoor|kebab/i.test(name)) return 'fire';
  return 'bowl';
}

export function FoodArt({ id, name, category = '' }) {
  if (id) return <StoredMealPhoto className="tab-art" id={id} alt={name} />;
  const art = artFor(name + ' ' + category);
  return <span className={'tab-art art-' + art}><FoodSticker name={art} /></span>;
}

const macros = [['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat']];
const extras = [['fiber', 'Fiber'], ['sugar', 'Sugar'], ['sodium', 'Sodium'], ['saturatedFat', 'Sat. fat']];

export function NutrientPills({ values = {}, unknownCarbs, extrasOnly = false }) {
  return <span className="food-pills">
    {(extrasOnly ? extras : macros).map(([key, label]) => Number.isFinite(values[key]) && !(key === 'carbs' && unknownCarbs) &&
      <span key={key} className={'pill-' + key}>{label} {number.format(values[key])}{key === 'sodium' ? 'mg' : 'g'}</span>)}
  </span>;
}
