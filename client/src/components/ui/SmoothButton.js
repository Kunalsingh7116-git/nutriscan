import { Skeleton } from '../Skeleton';
// React 18 / plain-CSS adaptation of SmoothUI SmoothButton's loading treatment.
// See docs/UI-SOURCES.md.
import { AnimatePresence, motion } from 'motion/react';
export default function SmoothButton({ children, loading, disabled, className = 'btn btn-primary', ...props }) {
  return <button type="button" {...props} className={`smooth-button ${className}`}
    disabled={disabled || loading} aria-busy={loading || undefined}>
    <span className="smooth-button-label" style={{ opacity: loading ? 0 : 1 }}>{children}</span>
    <AnimatePresence initial={false}>{loading && <motion.span className="smooth-button-loader" aria-hidden="true"
      initial={{ opacity: 0, scale: .95 }} animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }} transition={{ duration: .2 }}><Skeleton className="ns-inline" /></motion.span>}</AnimatePresence>
  </button>;
}
