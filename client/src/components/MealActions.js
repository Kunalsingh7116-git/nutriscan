import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Apple, Check, ChevronDown, Moon, Sun, Sunrise, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import ActionDialog from './ActionDialog';
import './MealActions.css';

const icons = { Breakfast: Sunrise, Lunch: Sun, Dinner: Moon, Snacks: Apple };
export const types = Object.keys(icons);

// Keep the source rows in server order until the undo window closes.
// A synchronous map claim prevents two taps from restoring or deleting twice.
export function useMealTrash(rows, onCommit) {
  const { workspaceCache } = useAuth();
  const trash = useRef(new Map());
  const [pending, setPending] = useState([]);
  const [notice, setNotice] = useState('');
  const [restored, setRestored] = useState(null);
  const undoButton = useRef(null);
  const focusRow = useRef(null);

  useLayoutEffect(() => {
    if (focusRow.current !== null) {
      const row = Array.from(document.querySelectorAll('[data-meal-row]'))
        .find(node => node.dataset.mealRow === String(focusRow.current));
      row?.querySelector('button')?.focus({ preventScroll: true });
      focusRow.current = null;
    } else if (pending.length) undoButton.current?.focus();
  }, [pending]);

  useEffect(() => {
    const entries = trash.current;
    return () => {
      for (const entry of entries.values()) entry.commit();
    };
  }, []);

  function remove(item) {
    const id = item.record_id;
    const entries = trash.current;
    if (entries.has(id)) return;
    const name = item.display_name || item.product_id || 'Meal';
    const entry = { item, name, sending: false };
    function release() {
      entries.delete(id);
      setPending(previous => previous.filter(row => row !== entry));
    }
    entry.undo = () => {
      if (entry.sending || entries.get(id) !== entry) return;
      clearTimeout(entry.timer);
      focusRow.current = id;
      setRestored(id);
      setNotice(name + ' restored.');
      release();
    };
    entry.commit = async () => {
      if (entry.sending || entries.get(id) !== entry) return;
      entry.sending = true;
      setNotice(previous => previous === name + ' removed. Undo available.' ? '' : previous);
      clearTimeout(entry.timer);
      setPending(previous => previous.filter(row => row !== entry));
      try {
        await api.delete('/consumption/' + encodeURIComponent(id));
        workspaceCache.current.clear();
        onCommit(id);
        window.dispatchEvent(new Event('nutriscan:alerts-updated'));
      } catch {
        setRestored(id);
        setNotice('Couldn’t remove ' + name + '. Try again.');
      } finally {
        release();
      }
    };
    entries.set(id, entry);
    setRestored(null);
    setNotice(name + ' removed. Undo available.');
    setPending(previous => [entry, ...previous]);
    entry.timer = setTimeout(entry.commit, 8000);
  }

  const feedback = <>
    <div role="status" className={notice.startsWith('Couldn’t') ? 'alert-box alert-error' : 'ns-status'}>{notice}</div>
    {pending.map(({ item, name, undo }, index) => <div key={item.record_id} className="save-notice ns-undo">
      {name} removed.
      <button type="button" className="text-button" ref={index === 0 ? undoButton : null}
        aria-label={'Undo removal of ' + name} onClick={undo}>Undo</button>
    </div>)}
  </>;
  return { visible: rows.filter(row => !trash.current.has(row.record_id)), remove, restored, feedback };
}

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
      if (!type) {
        close();
        onRemoved(item);
        return;
      }
      await api.patch(path + '/type', { meal_type: type });
      workspaceCache.current.clear();
      close();
      onChanged(item.record_id, type);
    } catch {
      setError('Couldn’t change the meal type. Try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <>
    {Icon && <button type="button" className="category-trigger" aria-expanded={panel === 'type'} aria-haspopup="dialog"
      aria-label={'Meal type for ' + name + ', ' + category} onClick={() => setPanel('type')}>
      <Icon size={18} />{category}<ChevronDown size={16} />
    </button>}
    <button type="button" className="icon-button remove-meal" aria-expanded={panel === 'remove'} aria-haspopup="dialog" aria-label={'Remove ' + name}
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
