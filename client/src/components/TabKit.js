import { memo, useLayoutEffect, useSyncExternalStore, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import { Sky, FoodSticker } from './ProfileSky';
import StoredMealPhoto from './StoredMealPhoto';
import TechText from './ui/TechText';
import { dateKey } from '../utils/mealDate';
import './TabKit.css';

const preference = typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
function subscribe(update) {
  preference?.addEventListener?.('change', update);
  return () => preference?.removeEventListener?.('change', update);
}
const reduced = () => Boolean(preference?.matches);
export function useInstant() {
  return useSyncExternalStore(subscribe, reduced);
}

export function useStepSlide(ref, step) {
  const previous = useRef(step);
  const instant = useInstant();
  useLayoutEffect(() => {
    const direction = Math.sign(step - previous.current);
    previous.current = step;
    const panel = ref.current;
    if (!direction || instant || !panel) return;
    const offset = direction * (getComputedStyle(panel).direction === 'rtl' ? -16 : 16);
    const animation = panel.animate?.([
      { transform: 'translateX(' + offset + 'px)' }, { transform: 'translateX(0)' },
    ], { duration: 180, easing: 'ease-out' });
    return () => animation?.cancel();
  }, [instant, ref, step]);
}

export function leanArrow(event) {
  const button = event.currentTarget;
  const arrow = button.querySelector('svg');
  if (!arrow) return;
  if (event.type !== 'pointermove' || event.pointerType !== 'mouse' || reduced()
    || !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
    arrow.style.removeProperty('translate');
    return;
  }
  const box = button.getBoundingClientRect();
  const lean = ratio => Math.max(-4, Math.min(4, 8 * ratio - 4)) + 'px';
  arrow.style.translate = lean((event.clientX - box.left) / box.width) + ' ' + lean((event.clientY - box.top) / box.height);
}

// One flexible row interpolates to the intrinsic height, including wrapped text.
export function Disclosure({ open, children }) {
  const instant = useInstant();
  const content = useRef(null);
  useLayoutEffect(() => {
    content.current.toggleAttribute('inert', !open);
  }, [open]);
  return <div ref={content} aria-hidden={!open} style={{
    display: 'grid', gridTemplateRows: open ? '1fr' : '0fr',
    transition: instant ? 'none' : 'grid-template-rows 200ms ease-out',
  }}>
    <div style={{ minHeight: 0, overflow: 'clip', display: 'flow-root' }}>{children}</div>
  </div>;
}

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

export function Total({ value, format = whole, prefix = '', plain = false }) {
  const instant = useInstant();
  const face = useRef(null);
  const previous = useRef(value);
  const [moving, setMoving] = useState(false);
  const final = prefix + format.format(value);
  useLayoutEffect(() => {
    const node = face.current;
    const start = previous.current;
    if (instant || start === value || !Number.isFinite(start) || !Number.isFinite(value)) {
      previous.current = value;
      node.textContent = '';
      setMoving(false);
      return;
    }
    setMoving(true);
    const began = performance.now();
    let frame;
    function draw(now) {
      const fraction = Math.min(1, Math.max(0, (now - began) / 300));
      previous.current = fraction === 1 ? value : start + (value - start) * fraction;
      node.textContent = prefix + format.format(previous.current);
      if (fraction < 1) frame = requestAnimationFrame(draw);
      else {
        node.textContent = '';
        setMoving(false);
      }
    }
    draw(began);
    return () => cancelAnimationFrame(frame);
  }, [final, format, instant, prefix, value]);
  return <span className="ns-total">
    <span ref={face} aria-hidden="true" hidden={!moving} />
    <span className={moving ? 'ns-status' : undefined} aria-live="polite" aria-atomic="true">
      {plain ? final : <Tech counter settled>{final}</Tech>}
    </span>
  </span>;
}

export const Tech = memo(function Tech({ children, counter = false, value, format = whole, prefix = '', settled = false }) {
  const instant = useInstant();
  const amount = value ?? children;
  if (counter && Number.isFinite(amount)) return <Total value={amount} format={format} prefix={prefix} />;
  const text = String(children);
  const canDraw = typeof ResizeObserver === 'function' && typeof IntersectionObserver === 'function'
    && typeof window.CanvasRenderingContext2D === 'function' && text.length < 32;
  if (instant || !canDraw) return <span>{text}</span>;
  return <span className="tab-tech">
    <span className="tech-label">{text}</span>
    <TechText key={text} text={text} fontWeight={800} fontSize={64} letterSpacing={-.04} selection={false} labels={false}
      specks={0} reach={counter ? 24 : 48} strokeWidth={1} dashLength={3} dashGap={1.5} draggable={false}
      intro={counter ? 'assemble' : 'type'} introDuration={settled ? 0 : counter ? .42 : .58} sweep={false} bounce={.18} />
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
  const instant = useInstant();
  return <motion.div role="group" aria-label={label} className={'tab-pills ' + className} layoutScroll>
    {options.map(option => {
      const key = option.value ?? option;
      const active = value === key;
      return <motion.button key={key} aria-label={option.description} type="button" aria-pressed={active}
        transition={{ duration: instant ? 0 : .18, ease: 'easeOut' }}
        onClick={event => {
          if (active) return;
          const button = event.currentTarget;
          const strip = button.parentElement;
          if (strip.scrollWidth > strip.clientWidth) {
            strip.scrollTo({ left: button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2, behavior: instant ? 'instant' : 'smooth' });
          }
          onChange(key);
        }}>
        {active && <motion.span className="pill-fill" aria-hidden="true" initial={false}
          layoutId={id} transition={{ duration: instant ? 0 : .18, ease: 'easeOut' }} />}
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
