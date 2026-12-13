import './ShinyText.css';

// React Bits Shiny Text, adapted to play once with no frame-by-frame React updates.
export default function ShinyText({ children }) {
  return <span className="ns-shine">{children}</span>;
}
