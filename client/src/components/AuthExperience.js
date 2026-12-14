import { useLayoutEffect } from 'react';
import { motion } from 'motion/react';
import { SkyTitle } from './TabKit';
import { Accent, EntryBrand, EntrySky, LegalLinks, bounce } from './EntrySky';
import useReducedMotion from '../hooks/useReducedMotion';
import './AuthExperience.css';

export default function AuthExperience({ children, title, headingRef, action }) {
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    if (window.scrollY > 0) window.scrollTo(0, 0);
  }, [title]);

  return <EntrySky className="auth-experience cloud-auth">
    <div className="auth-shell">
      <div className="entry-mast">
        <EntryBrand />
        {['avocado', 'fire', 'berry', 'bowl'].map((name, index) =>
          <Accent key={name} name={name} index={index} />)}
      </div>
      <motion.div className="entry-panel" layout={reduced ? false : 'size'}
        layoutId={reduced ? undefined : 'entry-panel'} transition={bounce}>
        <motion.div key={title} className="entry-form"
          initial={reduced ? false : { opacity: 0, y: 23, x: action ? 18 : -18 }}
          animate={{ opacity: 1, x: 0, y: 0 }} transition={bounce}>
          {action}
          {title && <div className="tab-intro">
            <h1 ref={headingRef} tabIndex={-1} data-focus-target><SkyTitle title={title} /></h1>
          </div>}
          {children}
        </motion.div>
      </motion.div>
      <LegalLinks />
    </div>
  </EntrySky>;
}
