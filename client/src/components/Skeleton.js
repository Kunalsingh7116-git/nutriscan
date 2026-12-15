import { useLayoutEffect, useRef, useState } from 'react';
import './Skeleton.css';

export function Skeleton({ shape = 'bar', width, height, className = '' }) {
  return <span aria-hidden="true" className={'ns-sk ns-' + shape + ' ' + className} style={{ width, height }} />;
}

const repeat = (count, render) => Array.from({ length: count }, (_, i) => render(i));
function Lines({ short = false }) {
  return <span className="ns-lines"><Skeleton width={short ? '48%' : '62%'} height={14} /><Skeleton width="84%" /></span>;
}

function Fuel() {
  return <div className="ns-fuel">
    <Skeleton shape="ring" />
    <div className="ns-tiles">{repeat(4, i => <Skeleton shape="tile" key={i} />)}</div>
  </div>;
}

function CalendarStrip() {
  return <div className="ns-days">{repeat(7, i => <Skeleton key={i} shape="day" />)}</div>;
}

function Items({ kind }) {
  const alerts = kind === 'alerts';
  const food = kind === 'food' || kind === 'log';
  return <>
    {kind === 'food' && <CalendarStrip />}
    {alerts && <Skeleton width="32%" height={25} />}
    {(kind === 'profile' || kind === 'health') &&
      <div className="ns-card ns-identity"><Skeleton shape="circle" width={68} height={68} /><Lines /></div>}
    {repeat(food ? 4 : 3, i => <div className="ns-card ns-item" key={i}>
      <Skeleton shape={food ? 'photo' : 'circle'} />
      <div className="ns-lines">
        <Lines short={i % 2 === 1} />
        {food && <div className="ns-pills">{repeat(3, j => <Skeleton key={j} height={17} width="24%" />)}</div>}
        {alerts && <Skeleton width="24%" height={8} />}
      </div>
      {!food && !alerts && <Skeleton width={16} height={16} />}
    </div>)}
  </>;
}

export function ScanSkeleton() {
  return <div className="ns-analysis">
    <div className="ns-card"><Skeleton shape="ring" />
      <div className="ns-lines">{['88%', '72%', '95%', '62%'].map(width =>
        <Skeleton key={width} className="ns-macro" width={width} height={12} />)}</div>
    </div>
    <span className="ns-scan-label">Scanning your meal...</span>
  </div>;
}

function Pair() {
  return <div className="ns-pair">{repeat(2, i => <div key={i} className="ns-panel">
    <Skeleton width="55%" height={17} /><Skeleton shape="block" />
  </div>)}</div>;
}

export function Placeholder({ kind, silent = false }) {
  let content;
  switch (kind) {
    case 'overview': content = <><div className="ns-panel"><Skeleton width="45%" height={19} /><Fuel /></div><Pair /></>; break;
    case 'fuel': content = <Fuel />; break;
    case 'summary': content = <Pair />; break;
    case 'scan': content = <ScanSkeleton />; break;
    case 'chart': content = <Skeleton shape="block" height="100%" />; break;
    case 'memory': content = <Skeleton shape="block" />; break;
    case 'compact': content = <Lines />; break;
    default: content = <Items kind={kind} />;
  }
  return <div className={'ns-placeholder ns-view-' + kind} data-skeleton={kind}
    aria-hidden={silent || undefined} role={silent ? undefined : 'status'}
    aria-label={silent ? undefined : kind === 'scan' ? 'Scanning your meal' : 'Updating content'}>
    {content}
  </div>;
}

// Keep one copy of the interactive content. Only the decorative layer
// survives for the fade, so it cannot steal focus or duplicate live regions.
export function Reveal({ pending, kind, children }) {
  const host = useRef(null);
  const [leaving, setLeaving] = useState(pending);
  const fade = !pending && leaving;
  useLayoutEffect(() => {
    if (pending) { setLeaving(true); return; }
    if (!leaving) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setLeaving(false);
      return;
    }
    const el = host.current;
    const oldHeight = el.firstElementChild?.getBoundingClientRect().height;
    const newHeight = el.getBoundingClientRect().height;
    const resize = oldHeight && newHeight && el.animate?.(
      [{height: oldHeight + 'px'}, {height: newHeight + 'px'}], {duration: 180, easing: 'ease-out'});
    setLeaving(true);
    const timer = setTimeout(() => setLeaving(false), 185);
    return () => { clearTimeout(timer); resize?.cancel?.(); };
  }, [pending, leaving]);
  return <div ref={host} className={'ns-slot' + (fade ? ' ns-reveal' : '')} aria-busy={pending}>
    {(pending || fade) && <Placeholder kind={kind} silent={!pending} />}
    {!pending && children}
  </div>;
}
