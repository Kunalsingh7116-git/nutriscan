import { useLayoutEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue } from 'motion/react';
import { Bell, BellRing, CheckCheck } from 'lucide-react';
import useHorizontalScrub from '../hooks/useHorizontalScrub';
import { useInstant } from './TabKit';
import NumberTicker from './ui/NumberTicker';

const options = [
  { value: 'All', label: 'All updates', Icon: Bell },
  { value: 'Unread', label: 'Unread', Icon: BellRing },
  { value: 'Read', label: 'Read', Icon: CheckCheck },
];
const slide = { duration: .18, ease: 'easeOut' };

export default function AlertFilters({ filter, counts, onChange }) {
  const instant = useInstant();
  const group = useRef(null);
  const bounds = useRef([]);
  const first = useRef(true);
  const animation = useRef([]);
  const [preview, setPreview] = useState(null);
  const left = useMotionValue(0);
  const width = useMotionValue(0);
  const active = options.findIndex(option => option.value === filter);

  function place(index) {
    const box = bounds.current[index];
    if (!box) return;
    animation.current.forEach(control => control.stop());
    if (instant) {
      left.set(box.left);
      width.set(box.width);
    } else {
      animation.current = [animate(left, box.left, slide), animate(width, box.width, slide)];
    }
  }

  useLayoutEffect(() => {
    const element = group.current;
    function measure() {
      bounds.current = Array.from(element.querySelectorAll('button'), button => ({
        left: button.offsetLeft, width: button.offsetWidth,
      }));
    }
    measure();
    if (first.current || instant) {
      first.current = false;
      left.set(bounds.current[active].left);
      width.set(bounds.current[active].width);
    } else {
      const box = bounds.current[active];
      animation.current = [animate(left, box.left, slide), animate(width, box.width, slide)];
    }
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
      const previous = bounds.current[active];
      measure();
      const next = bounds.current[active];
      if (previous.left === next.left && previous.width === next.width) return;
      animation.current.forEach(control => control.stop());
      left.set(next.left);
      width.set(next.width);
    }) : null;
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      animation.current.forEach(control => control.stop());
    };
  }, [active, instant, left, width]);

  const scrub = useHorizontalScrub({
    active,
    selectedOnly: true,
    onPreview(position, nearest, crossed) {
      const low = Math.floor(position);
      const high = Math.ceil(position);
      const before = bounds.current[low];
      const after = bounds.current[high];
      if (!before || !after) return;
      if (preview === null) animation.current.forEach(control => control.stop());
      const fraction = position - low;
      left.set(before.left + (after.left - before.left) * fraction);
      width.set(before.width + (after.width - before.width) * fraction);
      if (preview === null || crossed) setPreview(nearest);
    },
    onDragEnd(target) {
      setPreview(null);
      if (target === active) place(active);
    },
    onCommit: index => onChange(options[index].value),
    onTouchTap(index) {
      if (index !== active) navigator.vibrate?.(8);
      onChange(options[index].value);
    },
  });

  return (
    <div ref={group} className="health-alerts-filters" role="group" aria-label="Filter alerts" {...scrub}>
      <motion.span className="health-filter-indicator" aria-hidden="true" style={{ x: left, width }} />
      {options.map(({ value, label, Icon }, index) => (
        <button key={value} type="button" data-scrub-item={index}
          aria-pressed={active === index} className={(preview ?? active) === index ? 'is-active' : ''}
          aria-label={label + ', ' + counts[index]} onClick={() => onChange(value)}>
          <Icon size={16} aria-hidden="true" /><span className="health-filter-label">{label}</span>
          <span className="health-filter-count" aria-hidden="true"><NumberTicker value={counts[index]} /></span>
        </button>
      ))}
    </div>
  );
}
