import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Bookmark, Check, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import useReducedMotion from '../hooks/useReducedMotion';
import { dateKey, timeKey } from '../utils/mealDate';
import api from '../utils/api';
import { FoodArt, NutrientPills, whole, spring } from './TabKit';
import './SavedFoods.css';
import './SavedFoods.css';

function QuickAdd({ food, onAdded }) {
  const { workspaceCache } = useAuth();
  const reduced = useReducedMotion();
  const [state, setState] = useState('idle');
  const request = useRef(null);
  const timer = useRef(null);
  const busy = state === 'saving';
  const added = state === 'added';
  useEffect(() => () => clearTimeout(timer.current), []);

  async function add() {
    if (busy || added) return;
    setState('saving');
    try {
      const now = new Date();
      if (request.current?.date !== dateKey(now)) {
        request.current = { id: crypto.randomUUID(), date: dateKey(now), time: timeKey(now) };
      }
      if (food.saved) {
        await api.post('/consumption/meal', { ...request.current, title: food.name, items: food.items, savedFoodId: food.id });
      } else {
        await api.post('/consumption', { ...request.current, product_id: food.id, quantity: 1 });
      }
      request.current = null;
      workspaceCache.current.clear();
      onAdded(food);
      setState('added');
      window.dispatchEvent(new Event('nutriscan:alerts-updated'));
      if (!reduced) navigator.vibrate?.(8);
      timer.current = setTimeout(() => setState('idle'), 1900);
    } catch { setState('failed'); }
  }

  return <>
    <motion.button type="button" className="btn pantry-add" disabled={busy || added} aria-busy={busy}
      aria-label={(added ? 'Added ' : 'Quick Add ') + food.name} onClick={add} data-added={added}
      whileTap={reduced ? undefined : { scale: .9 }} transition={spring}>
      {busy ? 'Adding…' : added ? <>Added <Check size={16} /></> : <>Quick Add <Plus size={16} /></>}
    </motion.button>
    {state === 'failed' && <p role="alert">Couldn’t log this serving. Try again.</p>}
  </>;
}

export default function SavedFoods({ foods, onAdded }) {
  return <ul className="pantry-grid">
    {foods.map(food => {
      const n = food.nutrition;
      const tags = [food.highProtein && 'High Protein', food.lowCarb && 'Low Carb', food.category].filter(Boolean);
      return <li key={food.key} className="tab-card tap-card pantry-card">
        <div className="pantry-cover">
          <FoodArt id={food.photo_id} name={food.name} category={food.category} />
          {food.saved && <span className="pantry-bookmark" aria-label="Saved"><Bookmark size={15} fill="currentColor" /></span>}
          {tags.length > 0 && <span className="pantry-stamp">{tags[0]}</span>}
        </div>
        <div className="pantry-body">
          <h3>{food.name}</h3>
          <p>{food.subtitle}</p>
          {n && <>
            <strong className="pantry-kcal">{whole.format(n.calories)} kcal</strong>
            <NutrientPills values={n} />
            <details><summary>Nutrition details</summary>
              <NutrientPills extrasOnly values={n} />
              {n.carbs == null && <p>Carbs not recorded</p>}
            </details>
          </>}
          {food.saved && <Link to={'/log-food?saved=' + encodeURIComponent(food.id)} className="inline-link">Review portions</Link>}
          {n ? <QuickAdd food={food} onAdded={onAdded} /> : <p>Nutrition unavailable</p>}
        </div>
      </li>;
    })}
  </ul>;
}
