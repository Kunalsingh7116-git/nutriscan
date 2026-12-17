import { useLayoutEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue } from 'motion/react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useInstant } from './TabKit';
import useHorizontalScrub from '../hooks/useHorizontalScrub';
import { preloadRoute } from '../utils/routeLoaders';

const selectionSpring = { type: 'spring', stiffness: 420, damping: 32, mass: .86 };

export default function MobileNavigation({ items, activeTab, unreadCount }) {
  const navigate = useNavigate();
  const dock = useRef(null);
  const [hovered, setHovered] = useState(null);
  const [preview, setPreview] = useState(null);
  const scrubbing = preview !== null;
  const selected = preview ?? activeTab;
  const instant = useInstant();
  const x = useMotionValue(0);
  const width = useMotionValue(0);
  const measured = useRef(false);

  // Drive the pill directly during a drag. Render labels only when a tab changes.
  useLayoutEffect(() => {
    if (scrubbing) return;
    const target = dock.current.querySelector('[data-nav-tab="' + activeTab + '"]');
    if (!target) return;
    const place = () => {
      const box = target.getBoundingClientRect();
      if (!box.width) return;
      const left = box.left - target.parentElement.getBoundingClientRect().left;
      if (!measured.current || instant) {
        x.jump(left);
        width.jump(box.width);
      } else {
        const timing = { duration: .18, ease: 'easeOut' };
        animate(x, left, timing);
        animate(width, box.width, timing);
      }
      measured.current = true;
    };
    place();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null;
    observer?.observe(target);
    window.addEventListener('resize', place);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
      x.stop();
      width.stop();
    };
  }, [activeTab, scrubbing, instant, width, x]);

  useLayoutEffect(() => {
    const navigation = dock.current;
    const viewport = document.documentElement;
    const update = () => {
      const height = navigation.getBoundingClientRect().height;
      if (height) viewport.style.setProperty('--workspace-dock-height', `${Math.ceil(height)}px`);
      else viewport.style.removeProperty('--workspace-dock-height');
    };
    update();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    if (observer) observer.observe(navigation);
    else window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', update);
      viewport.style.removeProperty('--workspace-dock-height');
    };
  }, []);

  const scrub = useHorizontalScrub({
    active: activeTab,
    onPreview(position, tab, crossed) {
      if (crossed) preloadRoute(items[tab].to);
      x.jump(position * width.get());
      if (crossed || !scrubbing) setPreview(tab);
    },
    onDragEnd: () => setPreview(null),
    onCommit: tab => navigate(items[tab].to),
    onTouchTap(tab) {
      if (tab !== activeTab) navigator.vibrate?.(8);
      navigate(items[tab].to);
    },
  });

  return (
    <nav ref={dock} className="mobile-bottom-nav" aria-label="Main navigation">
      <div className="nav-track" data-scrubbing={scrubbing || undefined}
        {...scrub}>
        <div className="nav-indicator-clip" aria-hidden="true"><motion.span className="nav-active-indicator" initial={false}
          style={{ x, width }} animate={{ scaleX: scrubbing ? 1.12 : 1 }}
          transition={instant ? { duration: 0 } : selectionSpring} /></div>
        {items.map(({ to, Icon, label }, index) => (
          <NavLink key={to} to={to} className="mobile-nav-item" draggable={false}
            data-nav-tab={index} data-scrub-item={index} data-selected={index === selected || undefined}
            onPointerEnter={event => { preloadRoute(to); if (event.pointerType === 'mouse') setHovered(index); }}
            onPointerLeave={() => setHovered(null)} onFocus={() => preloadRoute(to)} onPointerDown={() => preloadRoute(to)}
            onClick={event => {
              if (index !== activeTab && event.detail > 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                navigator.vibrate?.(8);
              }
            }}>
            <motion.span className="dock-icon" initial={false} aria-hidden="true"
              animate={{ y: index === hovered ? -4 : index === selected ? -2 : 0,
                scale: index === hovered ? 1.23 : index === selected ? 1.12 : 1 }}
              transition={instant ? { duration: 0 } : selectionSpring}>
              <Icon size={19} />
            </motion.span>
            <span>{label}</span>
            {to === '/alerts' && unreadCount > 0 && <span className="nav-count" aria-label={`${unreadCount} unread`}>{unreadCount}</span>}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
