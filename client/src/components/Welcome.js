import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useSpring } from 'motion/react';
import { ArrowRight, Check, Droplet, Flame } from 'lucide-react';
import LiquidWater from './LiquidWater';
import { Tech } from './TabKit';
import { Accent, EntryBrand, EntrySky, LegalLinks, Pop, bounce } from './EntrySky';
import useReducedMotion from '../hooks/useReducedMotion';
import './Welcome.css';

const slides = [
  { lines: ['Snap meals', 'in a second'], detail: 'Take a photo to estimate calories and macros.', stickers: ['avocado', 'berry', 'bowl'], scene: Scan },
  { lines: ['Track macros', '& hydration'], detail: 'See your daily targets fill up with every meal and sip.', stickers: ['fire', 'water'], scene: Targets },
  { lines: ['Your food story', 'in one place'], detail: 'Look back at your meals, one photo at a time.', stickers: ['berry', 'avocado'], scene: Highlights },
];

function Scan() {
  return <Pop className="tour-scan" angle={-4}>
    <div className="tour-paper">
      <div className="tour-photo"><img src="/nutriscan-meal.webp" alt="" draggable="false" />
        <i className="tour-frame" /><i className="tour-beam" />
      </div>
      <div className="tour-caption"><Check size={16} strokeWidth={3} />Chicken &amp; quinoa bowl</div>
      <div className="tour-macros"><span>38g protein</span><span>52g carbs</span><span>16g fat</span></div>
    </div>
  </Pop>;
}

function Targets() {
  const reduced = useReducedMotion();
  const ripple = useRef(null);
  return <>
    <Pop className="tour-energy" angle={-6}>
      <div className="tour-paper">
        <svg viewBox="0 0 120 120">
          <defs><linearGradient id="tour-green"><stop stopColor="#72d485"/><stop offset="1" stopColor="#10815b"/></linearGradient></defs>
          <circle cx="60" cy="60" r="51" fill="none" stroke="#e6f6ea" strokeWidth="10" />
          <motion.circle cx="60" cy="60" r="51" fill="none" transform="rotate(-90 60 60)" stroke="url(#tour-green)"
            strokeWidth="10" strokeLinecap="round" initial={reduced ? false : { pathLength: 0 }}
            animate={{ pathLength: .74 }} transition={{ ...bounce, stiffness: 90, delay: .2 }} />
        </svg>
        <div><Flame size={20} fill="#ffb05b" color="#f4863f" /><strong>1,480</strong>of 2,000 kcal</div>
      </div>
    </Pop>
    <Pop className="tour-drink" delay={.16} angle={8}>
      <div className="tour-paper">
        <LiquidWater progress={.625} rippleRef={ripple} sensors={false} />
        <span><Droplet size={15} fill="#4ab4ff" /> Water intake</span><strong>1,250 ml</strong>
      </div>
    </Pop>
  </>;
}

function Highlights() {
  const reduced = useReducedMotion();
  const tilt = useSpring(0, bounce);
  return <motion.div className="tour-fan" style={{ rotateY: tilt }}
    onPointerMove={event => {
      if (reduced) return;
      const box = event.currentTarget.getBoundingClientRect();
      tilt.set(22 * ((event.clientX - box.left) / box.width - .5));
    }}
    onPointerLeave={() => tilt.set(0)} onPointerUp={() => tilt.set(0)}>
    {['Avocado', 'Chicken', 'Quinoa bowl'].map((label, index) =>
      <Pop key={label} className={'tour-print print-' + index} delay={.08 * index} angle={[-16, 15, -3][index]}>
        <motion.div className="tour-paper" whileHover={reduced ? undefined : { y: -14, scale: 1.06 }} transition={bounce}>
          <div className="tour-photo"><img src="/nutriscan-meal.webp" draggable="false" alt="" /></div>
          {label}
        </motion.div>
      </Pop>)}
  </motion.div>;
}

export default function Welcome({ onGuest, busy, ready, error }) {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const { lines, detail, stickers, scene: Scene } = slides[index];
  const last = index === slides.length - 1;
  const spring = reduced ? { duration: 0 } : bounce;
  function move(delta) {
    if (!busy) setIndex(current => Math.max(0, Math.min(slides.length - 1, current + delta)));
  }
  return <EntrySky className="tour">
    <header className="tour-bar">
      <EntryBrand />
      <div className="tour-dots" role="group" aria-label="Welcome slides">
        {slides.map(({ lines }, i) => <button type="button" key={i} onClick={() => setIndex(i)}
          aria-current={index === i ? 'step' : undefined} disabled={busy} aria-label={lines.join(' ')}>
          <motion.span initial={false} animate={{ width: index === i ? 22 : 8 }} transition={spring} />
        </button>)}
      </div>
      <motion.button type="button" className="tour-login" disabled={busy} whileTap={reduced ? undefined : { scale: .9 }}
        transition={spring} onClick={() => navigate('/login')}>Login</motion.button>
    </header>

    <motion.div className="tour-stage" aria-hidden="true" onPanEnd={(_, { offset }) => {
      if (Math.abs(offset.x) > Math.max(40, Math.abs(offset.y))) move(offset.x < 0 ? 1 : -1);
    }}>
      <AnimatePresence>
        <motion.div className={'tour-scene tour-slide-' + index} key={index}
          exit={reduced ? undefined : { opacity: 0, scale: .78, y: -36, transition: { duration: .18 } }}>
          <Scene />
          {stickers.map((name, i) => <Accent name={name} index={i} key={name} />)}
          {[0, 1, 2].map(i => <Pop className={'tour-star star-' + i} delay={.22 + i * .08} key={i}>✦</Pop>)}
        </motion.div>
      </AnimatePresence>
    </motion.div>

    <section className="tour-copy">
      <div aria-live="polite" aria-atomic="true">
        <motion.div key={index} initial={reduced ? false : { y: 34, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          transition={reduced ? spring : { ...bounce, delay: .1 }}>
          <h1><Tech>{lines[0]}</Tech>{' '}<Tech>{lines[1]}</Tech></h1>
          <p>{detail}</p>
        </motion.div>
      </div>
      <motion.button className="tour-next" type="button" disabled={busy} whileTap={reduced ? undefined : { scale: .95 }}
        transition={spring} onClick={() => last ? navigate('/register') : move(1)}>
        {last ? 'Get Started' : 'Continue'} <ArrowRight size={19} aria-hidden="true" />
      </motion.button>
      <motion.button type="button" className="tour-guest" disabled={busy} aria-busy={busy}
        whileTap={reduced ? undefined : { scale: .95 }} transition={spring} onClick={onGuest}>
        {busy && !ready && <span className="spinner" aria-hidden="true" />}
        {ready ? 'Guest session ready.' : 'Continue as Guest'}
      </motion.button>
      {error && <p role="alert">{error}</p>}
      <LegalLinks welcome />
    </section>
  </EntrySky>;
}
