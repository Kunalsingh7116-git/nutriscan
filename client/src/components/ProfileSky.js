import { motion, useSpring } from 'motion/react';
import { Link } from 'react-router-dom';
import { Settings } from 'lucide-react';
import { ProfileAvatar } from './ProfileIdentity';
import useReducedMotion from '../hooks/useReducedMotion';

const spring = { stiffness: 360, damping: 19, mass: .68 };

// Die-cut illustrations share a white edge and a small offset shadow.
const stickers = {
  avocado: <>
    <path fill="#24764b" d="M52 6C30 3 28 25 14 48 0 72 19 94 48 94c28 0 45-22 35-44L70 21Q65 7 52 6Z"/>
    <path fill="#b7e661" d="M49 11C33 11 31 32 19 50 6 71 24 87 47 87s38-18 30-35C63 26 66 11 49 11Z"/>
    <path fill="#ecf9a9" d="M49 24c-9 0-11 14-21 31-8 15 3 26 19 26s30-13 22-27C57 35 59 24 49 24Z"/>
    <circle cx="47" cy="62" r="17" fill="#884526"/><circle cx="45" cy="59" r="14" fill="#b46232"/>
    <path d="M36 59q1-7 9-9" fill="none" stroke="#f1ab65" strokeWidth="5" strokeLinecap="round"/>
    <path d="M33 34q3-10 7-13" stroke="#fffcd8" strokeWidth="4" strokeLinecap="round"/>
  </>,
  fire: <>
    <path fill="#ef4d27" d="M47 5C45 29 23 29 23 54L14 42C0 76 27 95 50 94 82 94 99 60 76 28l-5 14C68 24 59 11 47 5Z"/>
    <path fill="#ff972c" d="M48 22c-3 16-17 21-15 39l-10-6c-1 22 12 32 27 32 23 0 32-21 26-35l-9 8Q65 35 48 22Z"/>
    <path fill="#ffe773" d="M53 46c-2 13-20 18-16 31 5 17 29 12 29-4q0-11-13-27Z"/>
    <path d="M41 40q-4 4-5 9" stroke="#fff5bd" strokeWidth="5" strokeLinecap="round"/>
  </>,
  berry: <>
    <path fill="#cf2e4a" d="M50 26C23 10-3 36 17 63q35 61 68-3C102 29 75 16 50 26Z"/>
    <path fill="#ff5063" d="M48 27C26 18 7 33 18 57q26 49 56 2c16-27 0-38-26-32Z"/>
    <path fill="#258356" d="M48 24Q35 8 20 14l13 13-15 11q18 1 28-6l7 15 5-15q10 8 24 3L68 24l9-10q-10-4-22 6L54 6l-8 1Z"/>
    <path d="M28 46v4m11 10v4m9 9v4m12-21v4m10-17v4m-28-3v4" stroke="#ffe78e" strokeWidth="5" strokeLinecap="round"/>
  </>,
  bowl: <>
    <path d="m60 50 24-39m-14 40L94 19" stroke="#a26645" strokeWidth="6" strokeLinecap="round"/>
    <path fill="#38844f" d="M12 59Q0 44 14 38q-2-16 15-12 14-13 23 6 18-6 31 22Z"/>
    <circle cx="62" cy="43" r="16" fill="#fff8d4"/><circle cx="63" cy="43" r="9" fill="#ffb827"/>
    <circle cx="31" cy="47" r="12" fill="#ff624f"/><circle cx="79" cy="48" r="9" fill="#9bcb4c"/>
    <path fill="#384da3" d="M7 51h86Q90 78 67 85v6H33v-6Q10 76 7 51Z"/>
    <path fill="#657bed" d="M8 51h76Q71 89 36 82 15 76 8 51Z"/>
    <path d="M8 54h84" stroke="#a3c2ff" strokeWidth="8" strokeLinecap="round"/>
    <path d="M24 65q4 7 13 9" fill="none" stroke="white" strokeWidth="5" strokeLinecap="round"/>
  </>,
};

function Sticker({ name, reduced }) {
  const x = useSpring(0, spring);
  const y = useSpring(0, spring);
  function attract(event) {
    if (reduced || event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    x.set((event.clientX - rect.left - rect.width / 2) * .25);
    y.set((event.clientY - rect.top - rect.height / 2) * .25);
  }
  return <div className={'sky-sticker sticker-' + name} aria-hidden="true"
    onPointerMove={attract} onPointerLeave={() => { x.set(0); y.set(0); }}>
    <motion.svg tabIndex={-1} viewBox="0 0 100 100" style={reduced ? undefined : { x, y }}
      initial={false} whileHover={reduced ? undefined : { scale: 1.14, rotate: 9 }}
      whileTap={reduced ? undefined : { scale: .82, rotate: -12 }} transition={{ type: 'spring', ...spring }}>
      <g filter="url(#sticker-edge)">{stickers[name]}</g>
    </motion.svg>
  </div>;
}

export default function ProfileSky({ user }) {
  const reduced = useReducedMotion();
  return <header className="profile-sky">
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <defs>
        <filter id="sticker-edge" x="-20%" y="-20%" width="140%" height="140%">
          <feMorphology in="SourceAlpha" operator="dilate" radius="4" result="outline" />
          <feFlood floodColor="white" /><feComposite in2="outline" operator="in" />
          <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
    </svg>
    <div className="sky-art">
      <svg viewBox="0 0 420 200" preserveAspectRatio="none" aria-hidden="true" className="sky-clouds">
        <path fill="#fff" opacity=".47" d="M0 55q18-1 20 17 34-11 37 17 23-5 29 14H0ZM420 40q-20-2-27 11-26-5-29 17-29-3-30 15h86Z"/>
        <path fill="#fff" opacity=".68" d="M0 128q36-29 63 5 42-25 60 13 31-8 50 22h73q15-32 47-23 14-32 44-23 21-32 52-9 14-10 31-9v96H0Z"/>
        <path fill="white" d="M0 153q32-20 59 8 30-12 52 8 29-5 39 14h120q17-24 52-14 19-26 51-12 16-23 47-20v63H0Z"/>
        <path fill="#fff" d="m132 31 3 9 9 3-9 3-3 9-3-9-9-3 9-3Zm149 32 3 10 10 3-10 3-3 10-3-10-10-3 10-3ZM56 114l2 6 6 2-6 2-2 6-2-6-6-2 6-2Zm314-17 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/>
      </svg>
      {Object.keys(stickers).map(name => <Sticker key={name} name={name} reduced={reduced} />)}
      <ProfileAvatar user={user} shared />
    </div>
    {!user.isGuest && <Link to="/profile/account" className="icon-button sky-settings" aria-label="Open account settings"
      viewTransition={!reduced}><Settings size={19} aria-hidden="true" /></Link>}
  </header>;
}
