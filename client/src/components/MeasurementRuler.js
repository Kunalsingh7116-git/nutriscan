import { useEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useMotionValueEvent, useTransform } from 'motion/react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { spring, Tech } from './TabKit';
import useReducedMotion from '../hooks/useReducedMotion';
import './MeasurementRuler.css';

const pitch = 13; // CSS pixels per tick
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

export default function MeasurementRuler({ label, unit, min, max, step = 1, value, start, change, clearable }) {
  const reduced = useReducedMotion();
  const shown = value ?? start;
  const low = Math.min(min, shown);
  const high = Math.max(max, shown);
  const major = step === 10 ? 100 : 5;
  const position = useMotionValue(shown / step);
  const x = useTransform(position, n => -n * pitch);
  const [tick, setTick] = useState(Math.round(shown / step));
  const [moving, setMoving] = useState(false);
  const drag = useRef(null);
  const destination = useRef(shown);
  const scale = useRef(null);
  const wheelStep = useRef(null);
  const display = moving ? tick * step : shown;
  const format = n => unit === 'kg' ? n.toFixed(1) : String(n);
  useMotionValueEvent(position, 'change', n => setTick(Math.round(n)));

  useEffect(() => () => position.stop(), [position]);
  useEffect(() => {
    if (shown !== destination.current) {
      destination.current = shown;
      position.jump(shown / step);
      setMoving(false);
    }
  }, [shown, position, step]);

  function settle(next, commit = true) {
    const target = clamp(+next.toFixed(1), low, high);
    destination.current = target;
    position.stop();
    if (reduced || Math.abs(position.get() - target / step) < .01) {
      position.jump(target / step);
      setMoving(false);
    } else {
      setMoving(true);
      animate(position, target / step, {
        ...spring, damping: 32, restDelta: .01, onComplete: () => setMoving(false),
      });
    }
    if (commit) change(target);
  }

  function begin(event) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    position.stop();
    drag.current = { id: event.pointerId, start: event.clientX, last: event.clientX,
      origin: position.get(), time: event.timeStamp, velocity: 0, moved: false };
  }

  function move(event) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const distance = d.start - event.clientX;
    if (!d.moved && Math.abs(distance) < 4) return;
    d.moved = true;
    const elapsed = event.timeStamp - d.time;
    if (elapsed > 0) {
      const speed = (d.last - event.clientX) / elapsed;
      d.velocity = elapsed > 90 ? 0 : .35 * d.velocity + .65 * speed;
      d.last = event.clientX;
      d.time = event.timeStamp;
    }
    setMoving(true);
    position.set(clamp(d.origin + distance / pitch, low / step, high / step));
  }

  function finish(event) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    if (event.type !== 'pointerup') {
      settle(shown, false);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const coast = !reduced && event.timeStamp - d.time < 80 ? clamp(d.velocity * 105 / pitch, -14, 14) : 0;
    const offset = d.moved ? coast : (event.clientX - rect.left - rect.width / 2) / pitch;
    settle(Math.round(position.get() + offset) * step);
  }

  function keyDown(event) {
    const targets = {
      ArrowRight: shown + step, ArrowUp: shown + step, ArrowLeft: shown - step, ArrowDown: shown - step,
      PageUp: shown + major, PageDown: shown - major, Home: low, End: high, Enter: shown, ' ': shown,
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    settle(targets[event.key]);
  }

  useEffect(() => {
    wheelStep.current = count => settle(destination.current + count * step);
  });

  // Horizontal trackpad and Shift+wheel gestures only. Normal vertical scroll belongs to the page.
  useEffect(() => {
    const node = scale.current;
    let travel = 0;
    function wheel(event) {
      const delta = event.shiftKey ? event.deltaY || event.deltaX : event.deltaX;
      if (!delta || (!event.shiftKey && Math.abs(delta) < Math.abs(event.deltaY))) return;
      event.preventDefault();
      travel += delta * (event.deltaMode === 0 ? 1 : pitch);
      if (Math.abs(travel) >= pitch) {
        const count = Math.trunc(travel / pitch);
        wheelStep.current(clamp(count, -5, 5));
        travel -= count * pitch;
      }
    }
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, []);

  // Only draw the visible neighbourhood, even for long weight and calorie scales.
  const ticks = [];
  for (let i = Math.max(Math.ceil(low / step), tick - 32); i <= Math.min(Math.floor(high / step), tick + 32); i++) {
    const number = i * step;
    const large = number % major === 0;
    ticks.push(<span key={i} className={'scale-tick' + (large ? ' major' : '') + (Math.abs(i - tick) <= 2 ? ' near' : '')}
      style={{ left: i * pitch }}>{large && <b>{number}</b>}</span>);
  }

  return <div className="measurement">
    <div className="measurement-top">
      <strong>{label}</strong>
      <div className="measurement-number">
        {moving ? format(display) : <Tech counter>{format(display)}</Tech>}
        <small>{unit}</small>
      </div>
      {value == null ? <button className="measure-set" type="button" aria-label={'Set ' + shown + ' ' + unit}
        onClick={() => settle(shown)}>Set</button>
        : clearable ? <button type="button" className="measure-clear" aria-label={'Clear ' + label}
          onClick={() => { settle(start, false); change(null); }}><X size={16} /></button>
          : <Check className="measure-check" aria-label="Set" size={18} />}
    </div>
    <div className="measurement-controls">
      <button type="button" aria-label={'Decrease ' + label} disabled={shown <= low}
        onClick={() => settle(shown - step)}><Minus size={17} /></button>
      <div className="measure-scale" ref={scale} role="slider" tabIndex={0} aria-label={label}
        aria-valuemin={low} aria-valuemax={high} aria-valuenow={display}
        aria-valuetext={(value == null && !moving ? 'Suggested ' : '') + format(display) + ' ' + unit}
        onKeyDown={keyDown} onPointerDown={begin} onPointerMove={move} onPointerUp={finish}
        onPointerCancel={finish} onLostPointerCapture={finish}>
        <motion.div className="scale-strip" aria-hidden="true" style={{ x }}>{ticks}</motion.div>
        <motion.span className="scale-needle" aria-hidden="true" initial={false}
          animate={{ scaleY: !reduced && display % major === 0 ? 1.14 : 1 }}
          transition={{ ...spring, damping: 14 }} />
      </div>
      <button type="button" aria-label={'Increase ' + label} disabled={shown >= high}
        onClick={() => settle(shown + step)}><Plus size={17} /></button>
    </div>
  </div>;
}
