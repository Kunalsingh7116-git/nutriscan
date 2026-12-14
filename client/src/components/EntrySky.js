import { motion } from 'motion/react';
import Brand from './Brand';
import { CloudWaves, FoodSticker } from './ProfileSky';
import useReducedMotion from '../hooks/useReducedMotion';
import './EntrySky.css';

export const bounce = { type: 'spring', stiffness: 260, damping: 20 };

export function Pop({ children, className = '', delay = 0, angle = 0 }) {
  const reduced = useReducedMotion();
  return <motion.div className={'entry-pop ' + className} aria-hidden="true"
    initial={reduced ? false : { y: 54, opacity: 0, scale: .34, rotate: angle - 16 }}
    animate={{ y: 0, opacity: 1, scale: 1, rotate: angle }}
    transition={reduced ? { duration: 0 } : { ...bounce, delay }}>
    <div className="entry-float" style={{ animationDelay: -delay * 7 + 's' }}>{children}</div>
  </motion.div>;
}

export function Accent({ name, index }) {
  return <Pop className={'entry-sticker entry-' + name} delay={.12 + .09 * index} angle={index % 2 ? 14 : -14}>
    {name === 'water' ? <svg viewBox="0 0 100 100">
      <path d="M50 5Q15 46 15 61a35 35 0 0 0 70 0Q85 46 50 5Z" fill="#2399ec" stroke="white" strokeWidth="8" strokeLinejoin="round" />
      <path d="M32 59q0-7 10-19" stroke="#b1f5ff" strokeWidth="9" strokeLinecap="round" fill="none"/>
    </svg> : <FoodSticker name={name} />}
  </Pop>;
}

export function EntryBrand() {
  const reduced = useReducedMotion();
  return <motion.div className="entry-brand" layoutId={reduced ? undefined : 'entry-brand'} transition={bounce}>
    <Brand />
  </motion.div>;
}

export function EntrySky({ children, className }) {
  return <main className={'entry-sky ' + className}>
    <div className="entry-air" aria-hidden="true"><CloudWaves className="entry-clouds" /></div>
    {children}
  </main>;
}

export function LegalLinks({ welcome = false }) {
  return <nav className="auth-legal-links" aria-label="About NutriScan and privacy">
    {!welcome && <a href="/about">About NutriScan</a>}
    <a href="/privacy">Privacy policy</a><a href="/terms">Terms of use</a>
  </nav>;
}
