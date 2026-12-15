// Adapted from Unlumen UI's free Shimmer Skeleton. See docs/UI-SOURCES.md.
export default function ShimmerSkeleton({ className = '', label = 'Loading' }) {
  return <div className={`shimmer-skeleton ${className}`} role="status" aria-label={label}>
    <span aria-hidden="true" />
  </div>;
}
