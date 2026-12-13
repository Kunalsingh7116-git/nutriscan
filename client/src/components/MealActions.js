import { useRef, useState } from 'react';
import { Apple, Check, ChevronDown, Moon, Sun, Sunrise, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import ActionDialog from './ActionDialog';
import './MealActions.css';

const icons = { Breakfast: Sunrise, Lunch: Sun, Dinner: Moon, Snacks: Apple };
export const types = Object.keys(icons);

export default function MealActions({ item, category, onChanged, onRemoved }) {
  const [panel, setPanel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const { workspaceCache } = useAuth();
  const name = item.display_name || item.product_id || 'this meal';
  const Icon = icons[category];
  const close = () => { setPanel(null); setError(''); };

  async function apply(type) {
    if (!panel || pending.current) return;
    if (type && type === category) { close(); return; }
    pending.current = true;
    setBusy(true);
    setError('');
    const path = '/consumption/' + encodeURIComponent(item.record_id);
    try {
      if (type) await api.patch(path + '/type', { meal_type: type });
      else await api.delete(path);
      workspaceCache.current.clear();
      close();
      if (type) onChanged(item.record_id, type);
      else {
        onRemoved(item.record_id);
        window.dispatchEvent(new Event('nutriscan:alerts-updated'));
      }
    } catch {
      setError(type ? 'Couldn’t change the meal type. Try again.' : 'Couldn’t remove this meal. Try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <>
    {Icon && <button type="button" className="category-trigger" aria-haspopup="dialog"
      aria-label={'Meal type for ' + name + ', ' + category} onClick={() => setPanel('type')}>
      <Icon size={18} />{category}<ChevronDown size={16} />
    </button>}
    <button type="button" className="icon-button remove-meal" aria-haspopup="dialog" aria-label={'Remove ' + name}
      onClick={() => setPanel('remove')}><Trash2 size={17} /></button>
    <ActionDialog open={panel === 'type'} sheet title="Meal type" description={name} busy={busy} onDismiss={close}>
      <div className="category-options">
        {types.map(type => {
          const Art = icons[type];
          return <button type="button" key={type} aria-pressed={category === type} data-initial={type === category || undefined}
            onClick={() => apply(type)} disabled={busy}>
            <span><Art size={19} /></span>{type}{category === type && <Check size={20} />}
          </button>;
        })}
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="btn btn-outline" type="button" disabled={busy} onClick={close}>Cancel</button>
    </ActionDialog>
    <ActionDialog open={panel === 'remove'} title="Remove meal?" description={<>Remove <strong>{name}</strong> from your food log?</>}
      busy={busy} onDismiss={close}>
      {error && <p role="alert">{error}</p>}
      <div className="action-buttons">
        <button type="button" className="btn btn-outline" data-initial disabled={busy} onClick={close}>Cancel</button>
        <button type="button" className="btn action-danger" disabled={busy} onClick={() => apply(null)}>{busy ? 'Removing…' : 'Remove'}</button>
      </div>
    </ActionDialog>
  </>;
}
