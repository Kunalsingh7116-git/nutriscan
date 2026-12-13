import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';

export function LoginScrollControls({ page, title, reducedMotion }) {
  const bar = useRef(null);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    let frame;
    function update() {
      frame = undefined;
      if (!bar.current) return;
      const root = document.scrollingElement || document.documentElement;
      const distance = root.scrollHeight - root.clientHeight;
      const scroll = window.scrollY;
      const progress = distance > 0 ? Math.max(0, Math.min(scroll / distance, 1)) : 0;
      bar.current.style.transform = `scaleX(${progress})`;
      setShowTop(scroll >= 300);
    }
    function schedule() {
      if (frame === undefined) frame = window.requestAnimationFrame(update);
    }
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    observer?.observe(page.current);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.cancelAnimationFrame(frame);
    };
  }, [page]);

  function goTop() {
    title.current.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  }

  return <>
    <div className="login-scroll-progress" aria-hidden="true" ref={bar} />
    <button className="login-back-top" data-visible={showTop} type="button" aria-label="Back to top"
      aria-hidden={!showTop || undefined} tabIndex={showTop ? 0 : -1} onClick={goTop}>
      <ArrowUp size={20} aria-hidden="true" />
    </button>
  </>;
}
