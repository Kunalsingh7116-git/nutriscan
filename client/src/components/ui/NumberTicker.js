// Adapted from Magic UI Number Ticker (MIT). See docs/UI-SOURCES.md.
import { Total } from '../TabKit';

export default function NumberTicker({ value, className = '' }) {
  return <span className={`number-ticker ${className}`}>
    <Total value={value} plain />
  </span>;
}
