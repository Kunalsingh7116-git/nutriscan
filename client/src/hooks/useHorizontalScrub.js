import { useEffect, useRef } from 'react';

function positionAt(x, centers) {
  const right = centers.findIndex(center => x < center);
  if (right === 0) return 0;
  if (right < 0) return centers.length - 1;
  return right - 1 + (x - centers[right - 1]) / (centers[right] - centers[right - 1]);
}

export default function useHorizontalScrub({
  active, onPreview, onCommit, onDragEnd, onTouchTap, selectedOnly = false,
}) {
  const press = useRef(null);
  const suppressClick = useRef(false);
  const cancel = useRef(null);

  useEffect(() => {
    const interrupt = () => cancel.current?.();
    window.addEventListener('blur', interrupt);
    window.addEventListener('resize', interrupt);
    return () => {
      window.removeEventListener('blur', interrupt);
      window.removeEventListener('resize', interrupt);
    };
  }, []);

  function finish(event, commit = false) {
    const tracked = press.current;
    if (!tracked || (event && tracked.id !== event.pointerId)) return;
    press.current = null;
    if (!tracked.dragging) {
      if (commit && event.pointerType === 'touch' && onTouchTap && tracked.item
        && document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-scrub-item]') === tracked.item) {
        suppressClick.current = true;
        onTouchTap(Number(tracked.item.dataset.scrubItem));
      }
      return;
    }
    const target = commit ? Math.round(positionAt(event.clientX, tracked.centers)) : active;
    onDragEnd?.(target);
    if (target !== active) onCommit(target);
  }
  cancel.current = finish;

  return {
    onPointerDown(event) {
      if (!event.isPrimary || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      suppressClick.current = false;
      const item = event.target.closest('[data-scrub-item]');
      press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, nearest: active, item,
        canDrag: !selectedOnly || Number(item?.dataset.scrubItem) === active };
    },
    onPointerMove(event) {
      const tracked = press.current;
      if (!tracked || tracked.id !== event.pointerId) return;
      if (!tracked.dragging) {
        const dx = Math.abs(event.clientX - tracked.x);
        const dy = Math.abs(event.clientY - tracked.y);
        if (dy > 8 && dy > dx) { press.current = null; return; }
        if (dx < 8) return;
        if (!tracked.canDrag) {
          press.current = null;
          suppressClick.current = true;
          return;
        }
        tracked.centers = Array.from(event.currentTarget.querySelectorAll('[data-scrub-item]'), item => {
          const { left, width } = item.getBoundingClientRect();
          return left + width / 2;
        });
        tracked.dragging = true;
        suppressClick.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      const position = positionAt(event.clientX, tracked.centers);
      const nearest = Math.round(position);
      const crossed = tracked.nearest !== nearest;
      tracked.nearest = nearest;
      if (crossed && event.pointerType === 'touch') navigator.vibrate?.(8);
      onPreview(position, nearest, crossed);
    },
    onPointerUp: event => finish(event, true),
    onPointerCancel: event => finish(event),
    onLostPointerCapture(event) {
      if (event.target === event.currentTarget) finish(event);
    },
    onContextMenu(event) {
      if (press.current?.canDrag) event.preventDefault();
    },
    onClickCapture(event) {
      if (!suppressClick.current || event.detail === 0) return;
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
