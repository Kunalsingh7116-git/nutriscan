import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Moon, Sun } from 'lucide-react';

const themeKey = 'ns_login_theme';
const darkQuery = '(prefers-color-scheme: dark)';
let fallbackTheme = null;

export function useLoginTheme() {
  const [choice, setChoice] = useState(() => {
    try {
      const saved = localStorage.getItem(themeKey);
      return saved === 'light' || saved === 'dark' ? saved : fallbackTheme;
    } catch { return fallbackTheme; }
  });
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(darkQuery).matches);
  const dark = choice ? choice === 'dark' : systemDark;

  useEffect(() => {
    const query = window.matchMedia(darkQuery);
    const update = () => setSystemDark(query.matches);
    query.addEventListener('change', update);
    update();
    return () => query.removeEventListener('change', update);
  }, []);

  function toggle() {
    const next = dark ? 'light' : 'dark';
    fallbackTheme = next;
    setChoice(next);
    try { localStorage.setItem(themeKey, next); } catch { /* Use the in-memory preference. */ }
  }

  return { dark, toggle };
}

export function LoginThemeSwitch({ dark, toggle }) {
  return <button className="login-theme-switch" type="button" role="switch"
    aria-checked={dark} aria-label="Dark mode" onClick={toggle}>
    <span className="login-theme-thumb">{dark ? <Moon size={15} aria-hidden="true" /> : <Sun size={15} aria-hidden="true" />}</span>
  </button>;
}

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
