import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import useReducedMotion from '../hooks/useReducedMotion';
import { spring } from './TabKit';
import api from '../utils/api';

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

async function enable(sub, zone) {
  const { data } = await api.put('/push', { ...sub.toJSON(), zone });
  return { sub, zone: data.zone };
}

export default function Reminder() {
  const { user } = useAuth();
  const supported = Boolean(window.isSecureContext && navigator.serviceWorker && window.PushManager && window.Notification);
  const [device, setDevice] = useState(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(supported && Notification.permission === 'granted');
  const [error, setError] = useState('');
  const reduced = useReducedMotion();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const enabled = Boolean(device);

  useEffect(() => {
    if (!supported || Notification.permission !== 'granted') return;
    let cancelled = false;
    async function restore() {
      const registration = await navigator.serviceWorker.getRegistration();
      const sub = await registration?.pushManager.getSubscription();
      if (!sub || cancelled) return;
      const { data } = await api.post('/push/status', { endpoint: sub.endpoint });
      if (!data.enabled || cancelled) return;
      setDevice({ sub, zone: data.zone });
      if (data.legacy || data.zone !== zone) {
        const updated = await enable(sub, zone);
        if (!cancelled) setDevice(updated);
      }
    }
    restore().catch(() => { if (!cancelled) setError('Couldn’t refresh reminders. Reopen Alerts to retry.'); })
      .finally(() => { if (!cancelled) setChecking(false); });
    return () => { cancelled = true; };
  }, [supported, zone, user.user_id]);

  function toast(message) {
    window.dispatchEvent(new CustomEvent('nutriscan:toast', { detail: message }));
  }

  async function update(action) {
    if (saving || checking) return;
    setError('');
    if (!supported) {
      setError('Open NutriScan in a browser with push support. On iPhone, add it to your Home Screen first.');
      return;
    }
    setSaving(true);
    try {
      if (action === 'test') {
        await api.post('/push/test', { endpoint: device.sub.endpoint });
        toast('Test sent. Check your device notifications.');
      } else if (action === 'off') {
        await api.delete('/push', { data: { endpoint: device.sub.endpoint } });
        await device.sub.unsubscribe().catch(() => {});
        setDevice(null);
        toast('Meal reminders turned off.');
      } else {
        const sub = await subscribe();
        if (!sub) {
          setError('Allow notifications in your browser’s site settings, then try again.');
          return;
        }
        setDevice(await enable(sub, zone));
        toast('You’ll get four meal reminders a day on this device.');
      }
    } catch (err) {
      setError(err.response?.status === 429 ? 'Please wait a minute before trying again.' :
        action === 'test' ? 'Test failed. Check notification permission and try again.' :
        'Couldn’t save your reminders. Check your connection and notification settings.');
    } finally { setSaving(false); }
  }
  const busy = checking || saving;
  return <section className="tab-card reminder-panel">
    <div className="reminder-top"><span className="alert-art tone-blue"><BellRing size={22} /></span>
      <div><h2 id="reminder-name">Daily meal reminder</h2>
        <p>Smart reminders sent automatically during Breakfast, Lunch, Evening Snacks &amp; Dinner hours.</p>
      </div>
      <button type="button" className="reminder-switch" role="switch" aria-checked={enabled} aria-labelledby="reminder-name"
        disabled={busy} onClick={() => update(enabled ? 'off' : 'on')}>
        <motion.span initial={false} animate={{ x: enabled ? 21 : 0 }} transition={reduced ? { duration: 0 } : spring} />
      </button>
    </div>
    {busy ? <span role="status">{checking ? 'Checking…' : 'Saving…'}</span> :
      enabled && <button type="button" className="text-button reminder-test" onClick={() => update('test')}>Test notification</button>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
