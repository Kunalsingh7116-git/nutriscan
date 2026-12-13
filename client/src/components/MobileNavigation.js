import { useLayoutEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue } from 'motion/react';
import { NavLink, useNavigate } from 'react-router-dom';
import useHorizontalScrub from '../hooks/useHorizontalScrub';
import { preloadRoute } from '../utils/routeLoaders';

const selectionSpring = { type: 'spring', stiffness: 420, damping: 32, mass: .86 };
const noMotion = { duration: 0 };

export default function MobileNavigation({ items, activeTab, unreadCount, reduced }) {
  const navigate = useNavigate();
  const dock = useRef(null);
  const [hovered, setHovered] = useState(null);
  const [preview, setPreview] = useState(null);
  const scrubbing = preview !== null;
  const selected = preview ?? activeTab;
  const x = useMotionValue(activeTab * 100 + '%');

  // Drive the pill directly during a drag. Render labels only when a tab changes.
  useLayoutEffect(() => {
    if (scrubbing) return;
    const position = activeTab * 100 + '%';
    if (reduced) { x.jump(position); return; }
    const slide = animate(x, position, selectionSpring);
    return () => slide.stop();
  }, [activeTab, reduced, scrubbing, x]);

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
      x.jump(position * 100 + '%');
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
          style={{ x }} animate={{ scaleX: !reduced && scrubbing ? 1.12 : 1 }}
          transition={reduced ? noMotion : selectionSpring} /></div>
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
              animate={{ y: reduced ? 0 : index === hovered ? -4 : index === selected ? -2 : 0,
                scale: reduced ? 1 : index === hovered ? 1.23 : index === selected ? 1.12 : 1 }}
              transition={reduced ? noMotion : selectionSpring}>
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
