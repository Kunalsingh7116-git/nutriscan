import { useEffect, useState } from 'react';
import { BellRing, ChevronDown, Clock3 } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import useReducedMotion from '../hooks/useReducedMotion';
import { spring } from './TabKit';
import api from '../utils/api';

function timeLabel(time) {
  const [h, m] = time.split(':');
  return (Number(h) % 12 || 12) + ':' + m + (Number(h) < 12 ? ' AM' : ' PM');
}

function TimePicker({ value, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const [h, m] = value.split(':').map(Number);
  const reduced = useReducedMotion();
  const choose = (hour, minute) => onChange([hour, minute].map(n => String(n).padStart(2, '0')).join(':'));
  function column(label, count, selected, change, start = 0) {
    return <div role="group" aria-label={label} className="clock-list">
      {Array.from({ length: count }, (_, i) => {
        const number = i + start;
        return <motion.button type="button" key={number} aria-pressed={number === selected}
          disabled={disabled} whileTap={reduced ? undefined : { scale: .92 }} transition={spring}
          onClick={() => change(number)}>{String(number).padStart(2, '0')}</motion.button>;
      })}
    </div>;
  }
  return <div className="clock-wrap" onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
    <button type="button" className="clock-pill" aria-label={'Reminder time ' + timeLabel(value)}
      aria-expanded={open} disabled={disabled} onClick={() => setOpen(!open)}>
      <Clock3 size={16} />{timeLabel(value)}<ChevronDown size={15} />
    </button>
    {open && <motion.div className="clock-options" initial={reduced ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }} transition={spring}
      ref={node => {
        if (node) node.querySelectorAll('.clock-list').forEach(list => {
          list.scrollTop = list.querySelector('[aria-pressed=true]').offsetTop - 40;
        });
      }}>
      <span>Hour</span><span>Minute</span><span>Period</span>
      {column('Hour', 12, h % 12 || 12, next => choose(next % 12 + (h >= 12 ? 12 : 0), m), 1)}
      {column('Minute', 60, m, next => choose(h, next))}
      <div>{['AM', 'PM'].map((label, i) => <button key={label} type="button" disabled={disabled}
        aria-pressed={Math.floor(h / 12) === i} onClick={() => choose(h % 12 + 12 * i, m)}>{label}</button>)}
        <button type="button" onClick={() => setOpen(false)}>Done</button>
      </div>
    </motion.div>}
  </div>;
}

async function subscribe() {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return null;
  const [{ data }] = await Promise.all([api.get('/push/key'), navigator.serviceWorker.register('/meal-push.js')]);
  const registration = await navigator.serviceWorker.ready;
  const manager = registration.pushManager;
  const existing = await manager.getSubscription();
  const key = Uint8Array.from(atob(data.publicKey.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0));
  if (existing) {
    if (new Uint8Array(existing.options.applicationServerKey).join() === key.join()) return existing;
    await existing.unsubscribe();
  }
  return manager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

export default function Reminder() {
  const { user, setUser } = useAuth();
  const supported = Boolean(window.isSecureContext && navigator.serviceWorker && window.PushManager && window.Notification);
  const [device, setDevice] = useState(null);
  const [time, setTime] = useState(user.mealReminder || '13:00');
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(supported && Notification.permission === 'granted');
  const [error, setError] = useState('');
  const reduced = useReducedMotion();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const active = device?.time || user.mealReminder;
  const enabled = Boolean(active);
  const changed = active !== time || (device && device.zone !== zone);

  useEffect(() => {
    if (!supported || Notification.permission !== 'granted') return;
    let cancelled = false;
    async function restore() {
      const registration = await navigator.serviceWorker.getRegistration();
      const sub = await registration?.pushManager.getSubscription();
      if (!sub) return;
      const { data } = await api.post('/push/status', { endpoint: sub.endpoint });
      if (!cancelled && data.time) {
        setDevice({ ...data, sub });
        setTime(data.time);
      }
    }
    restore().catch(() => { if (!cancelled) setError('Couldn’t check reminders. Reopen Alerts to retry.'); })
      .finally(() => { if (!cancelled) setChecking(false); });
    return () => { cancelled = true; };
  }, [supported, user.user_id]);

  function toast(message) {
    window.dispatchEvent(new CustomEvent('nutriscan:toast', { detail: message }));
  }
  async function update(action) {
    if (saving || checking) return;
    setSaving(true);
    setError('');
    try {
      if (action === 'test') {
        await api.post('/push/test', { endpoint: device.sub.endpoint });
        toast('Test sent. Check your device notifications.');
        return;
      }
      if (action === 'off' && device) {
        await api.delete('/push', { data: { endpoint: device.sub.endpoint } });
        await device.sub.unsubscribe().catch(() => {});
        setDevice(null);
      } else if (action === 'on' && supported) {
        const sub = device?.sub || await subscribe();
        if (!sub) {
          setError('Notifications are off. Allow them in your browser’s site settings, then try again.');
          return;
        }
        const { data } = await api.put('/push', { ...sub.toJSON(), time, zone });
        setDevice({ sub, time: data.time, zone: data.zone });
      } else {
        await api.put('/users/me', { mealReminder: action === 'off' ? null : time });
      }
      const mealReminder = action === 'on' && !supported ? time : null;
      setUser(current => current?.user_id === user.user_id ? { ...current, mealReminder } : current);
      toast(action === 'off' ? 'Reminder turned off.' :
        (supported ? 'Device reminder' : 'In-app reminder') + ' set for ' + timeLabel(time) + '.');
    } catch (err) {
      setError(err.response?.status === 429 ? 'Please wait a minute before trying again.' :
        action === 'test' ? 'Test failed. Check notification permission and try again.' :
        'Couldn’t save your reminder. Check your connection and notification settings.');
    } finally { setSaving(false); }
  }
  const busy = checking || saving;
  return <section className="tab-card reminder-panel">
    <div className="reminder-top"><span className="alert-art tone-blue"><BellRing size={22} /></span>
      <div><h2 id="reminder-name">Daily meal reminder</h2>
        <p>{!supported ? 'In-app only here. Use Chrome or add NutriScan to your iPhone Home Screen for device alerts.'
          : device ? 'Daily on this device at ' + timeLabel(device.time) + ' · ' + device.zone
            : enabled ? 'In-app only. Enable device notifications below.' : 'Get a daily nudge, even with NutriScan closed.'}</p>
      </div>
      <button type="button" className="reminder-switch" role="switch" aria-checked={enabled} aria-labelledby="reminder-name"
        disabled={busy} onClick={() => update(enabled ? 'off' : 'on')}>
        <motion.span initial={false} animate={{ x: enabled ? 21 : 0 }} transition={reduced ? { duration: 0 } : spring} />
      </button>
    </div>
    <div className="reminder-time">
      <TimePicker value={time} onChange={setTime} disabled={busy} />
      {enabled && (changed || (supported && !device)) ?
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => update('on')}>
          {supported && !device ? 'Enable device alerts' : 'Save time'}</button> :
        device && <button type="button" className="text-button" disabled={busy} onClick={() => update('test')}>Test notification</button>}
      {busy && <span role="status">{checking ? 'Checking…' : 'Saving…'}</span>}
    </div>
    {error && <p role="alert">{error}</p>}
  </section>;
}
