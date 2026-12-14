import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Plus, X } from 'lucide-react';
import { spring } from './TabKit';
import useReducedMotion from '../hooks/useReducedMotion';
import './AllergyChips.css';

const choices = [
  ['🥛', 'Dairy / Lactose'], ['🥜', 'Peanuts'], ['🌾', 'Gluten / Wheat'],
  ['🥚', 'Eggs'], ['🌰', 'Tree Nuts'], ['🦐', 'Shellfish / Seafood'],
  ['🫘', 'Soy'], ['🌱', 'Sesame'],
];
const legacyIcons = new Map([['Milk', '🥛'], ['Wheat', '🌾'], ['Fish', '🐟']]);
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

export default function AllergyChips({ selected, onChange }) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [other, setOther] = useState('');
  const button = useRef(null);
  const full = selected.length >= 30;
  // Retain more specific entries such as Milk and Wheat exactly as recorded.
  const extras = selected.filter(name => !choices.some(([, label]) => same(label, name)));
  const options = [...choices, ...extras.map(name => [legacyIcons.get(name) || '🍽️', name])];

  function close() {
    setOther('');
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  }

  function add(event) {
    event.preventDefault();
    const name = other.trim();
    if (!name || full) return;
    const match = choices.find(([, label]) => same(name, label));
    if (!selected.some(item => same(item, name))) onChange([...selected, match?.[1] ?? name]);
    close();
  }

  return <section className="food-allergies" aria-labelledby="allergy-heading">
    <h2 id="allergy-heading">Any food allergies or intolerances?</h2>
    <p className="setup-tip">Optional · Select all that apply.</p>
    <div className="allergy-chips">
      {options.map(([icon, label]) => {
        const active = selected.some(item => same(item, label));
        return <motion.button type="button" key={label} aria-pressed={active} disabled={full && !active}
          whileTap={reduced ? undefined : { scale: .95 }} transition={spring}
          onClick={() => onChange(active ? selected.filter(item => !same(item, label)) : [...selected, label])}>
          <motion.span className="allergy-sticker" aria-hidden="true" initial={false}
            animate={{ rotate: active && !reduced ? -12 : 0, scale: active && !reduced ? 1.22 : 1 }}
            transition={{ ...spring, damping: 12 }}>{icon}</motion.span>
          <span>{label}</span>
          {active && <Check aria-hidden="true" className="allergy-check" size={16} strokeWidth={3} />}
        </motion.button>;
      })}
      <button type="button" ref={button} className="other-chip" aria-expanded={open}
        onClick={() => open ? close() : setOpen(true)} disabled={full && !open}>
        {open ? <X size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}Other
      </button>
    </div>
    {full && <p className="setup-tip" role="status">Remove an item to add another.</p>}
    {open && <form onSubmit={add}>
      <input autoFocus className="form-input" aria-label="Other allergy" placeholder="e.g. Mustard" maxLength={120}
        value={other} onChange={event => setOther(event.target.value)}
        onKeyDown={event => { if (event.key === 'Escape') close(); }} />
      <button type="submit" className="btn btn-outline" disabled={full || !other.trim()}>Add</button>
    </form>}
  </section>;
}
