import { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trash2 } from 'lucide-react';
import { FoodSticker, useInstant, Tech } from './TabKit';
import './ActionDialog.css';

function Panel({ open, setMounted, sheet, title, description, busy, onDismiss, children }) {
  const dialog = useRef(null);
  const id = useId();
  const instant = useInstant();
  const panel = useRef(null);
  const animation = useRef(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    const content = panel.current;
    const close = () => {
      node.close();
      setMounted(false);
    };
    content.toggleAttribute('inert', !open);
    if (open) {
      if (!node.open) node.showModal();
      setMounted(true);
      node.querySelector('[data-initial]')?.focus({ preventScroll: true });
    }
    if (instant || !content.animate) {
      animation.current?.cancel();
      animation.current = null;
      if (!open) close();
      return;
    }
    if (!animation.current && open) {
      animation.current = content.animate([
        { transform: sheet ? 'translateY(130px)' : 'translateY(16px) scale(.91)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ], { duration: 240, easing: 'ease-out', fill: 'both' });
    }
    const player = animation.current;
    if (!player) { close(); return; }
    if ((player.playbackRate > 0) !== open) player.reverse();
    player.onfinish = () => {
      if (!open) {
        player.cancel();
        animation.current = null;
        close();
      }
    };
    return () => { player.onfinish = null; };
  }, [instant, open, sheet, setMounted]);

  useLayoutEffect(() => {
    const node = dialog.current;
    return () => {
      animation.current?.cancel();
      animation.current = null;
      node?.close();
    };
  }, []);

  return <dialog ref={dialog} className={'action-dialog' + (sheet ? ' action-sheet' : '')}
    aria-labelledby={id} aria-describedby={id + '-description'} aria-busy={busy}
    onCancel={event => { event.preventDefault(); if (!busy) onDismiss(); }}
    onClick={event => { if (event.target === event.currentTarget && !busy) onDismiss(); }}>
    <section className="action-panel" ref={panel}>
      <div className="action-illustration" aria-hidden="true">
        <FoodSticker name={sheet ? 'avocado' : 'bowl'} />{!sheet && <Trash2 size={17} />}
      </div>
      <h2 id={id}><Tech>{title}</Tech></h2>
      <p id={id + '-description'}>{description}</p>
      {children}
    </section>
  </dialog>;
}

export default function ActionDialog({ open, ...props }) {
  const [mounted, setMounted] = useState(open);
  if (!mounted && !open) return null;
  return createPortal(<Panel open={open} setMounted={setMounted} {...props} />, document.body);
}
