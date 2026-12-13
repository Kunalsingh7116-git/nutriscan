import { useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { Trash2 } from 'lucide-react';
import { FoodSticker, spring, Tech } from './TabKit';
import useReducedMotion from '../hooks/useReducedMotion';
import './ActionDialog.css';

function Panel({ sheet, title, description, busy, onDismiss, children }) {
  const dialog = useRef(null);
  const id = useId();
  const reduced = useReducedMotion();
  const present = useIsPresent();
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    node.querySelector('[data-initial]')?.focus({ preventScroll: true });
    return () => node.close();
  }, []);

  return <dialog ref={dialog} className={'action-dialog' + (sheet ? ' action-sheet' : '')}
    aria-labelledby={id} aria-describedby={id + '-description'} aria-busy={busy}
    onCancel={event => { event.preventDefault(); if (!busy) onDismiss(); }}
    onClick={event => { if (event.target === event.currentTarget && !busy) onDismiss(); }}>
    <motion.section className="action-panel" inert={present ? undefined : ''}
      initial={reduced ? false : { y: sheet ? 130 : 16, opacity: 0, scale: sheet ? 1 : .91 }}
      animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: sheet ? 64 : 12, opacity: 0, transition: { duration: reduced ? 0 : .14 } }}
      transition={reduced ? { duration: 0 } : { ...spring, opacity: { duration: .15 } }}>
      <div className="action-illustration" aria-hidden="true">
        <FoodSticker name={sheet ? 'avocado' : 'bowl'} />{!sheet && <Trash2 size={17} />}
      </div>
      <h2 id={id}><Tech>{title}</Tech></h2>
      <p id={id + '-description'}>{description}</p>
      {children}
    </motion.section>
  </dialog>;
}

export default function ActionDialog({ open, ...props }) {
  return createPortal(<AnimatePresence>{open && <Panel key="dialog" {...props} />}</AnimatePresence>, document.body);
}
