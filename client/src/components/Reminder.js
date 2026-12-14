import { useEffect, useRef, useState } from 'react';
import { BellRing } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import useReducedMotion from '../hooks/useReducedMotion';
import { spring } from './TabKit';
import {
  disableReminders, enableReminders, meals, needsInstallation, requestExact, restoreReminders, testReminder, toast,
} from '../utils/reminders';

export default function Reminder({ onSchedule }) {
  const { user: { user_id: id } } = useAuth();
  const [device, setDevice] = useState(null);
  const updating = useRef(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');
  const reduced = useReducedMotion();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const enabled = Boolean(device);
  const install = needsInstallation();
  const alarmKey = 'ns:local-alarms:' + id;

  useEffect(() => {
    if (checking || !onSchedule) return;
    const local = ['android', 'capacitor', 'cordova', 'timer'].includes(device?.mode);
    let since = null;
    try {
      if (local) {
        since = Number(localStorage.getItem(alarmKey)) || Date.now();
        localStorage.setItem(alarmKey, String(since));
      }
    } catch { /* Storage can be unavailable in private windows. */ }
    onSchedule(since);
  }, [checking, device, alarmKey, onSchedule]);

  useEffect(() => {
    let cancelled = false;
    let version = 0;
    function refresh() {
      const current = ++version;
      const live = () => !cancelled && current === version;
      setChecking(true);
      restoreReminders(id, zone)
        .then(state => { if (live()) setDevice(state); })
        .catch(() => { if (live()) setError('Couldn’t refresh reminders. Reopen Alerts to retry.'); })
        .finally(() => { if (live()) setChecking(false); });
    }
    refresh();
    window.addEventListener('nutriscan:bridge-ready', refresh);
    document.addEventListener('deviceready', refresh);
    function resume() {
      if (!document.hidden && !updating.current && window.NutriScanReminders) refresh();
    }
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      cancelled = true;
      window.removeEventListener('nutriscan:bridge-ready', refresh);
      document.removeEventListener('deviceready', refresh);
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [id, zone]);

  async function update(action) {
    if (saving || checking) return;
    setError('');
    updating.current = true;
    setSaving(true);
    try {
      if (action === 'test') {
        await testReminder(device);
        if (device.mode !== 'timer') toast('Test sent. Check your device notifications.');
      } else if (action === 'exact') {
        const result = await requestExact();
        if (result?.exact) setDevice(current => ({ ...current, exact: true }));
      } else if (action === 'off') {
        await disableReminders(device, id);
        try { localStorage.removeItem(alarmKey); } catch { /* No saved schedule. */ }
        setDevice(null);
        toast('Meal reminders turned off.');
      } else {
        const state = await enableReminders(id, zone);
        try { localStorage.removeItem(alarmKey); } catch { /* Start a fresh schedule. */ }
        setDevice(state);
        toast(state.mode === 'timer' ? 'Meal reminders are on while NutriScan is open.' :
          state.missedWelcome ? 'Reminders saved. Use Test notification to check delivery.' :
          'You’ll get four meal reminders a day on this device.');
      }
    } catch (err) {
      setError(err.message === 'permission' || err.name === 'NotAllowedError' ?
        'Allow notifications in your device or site settings, then try again.' :
        err.response?.status === 429 ? 'Please wait a minute before trying again.' :
        action === 'test' ? 'Test failed. Check notification permission and try again.' :
        'Couldn’t save your reminders. Check your connection and notification settings.');
    } finally { updating.current = false; setSaving(false); }
  }
  const busy = checking || saving;
  return <section className="tab-card reminder-panel">
    <div className="reminder-top"><span className="alert-art tone-blue"><BellRing size={22} /></span>
      <div><h2 id="reminder-name">Daily meal reminder</h2>
        <p>{enabled ? 'Four reminders a day on this device.' : 'Get a nudge to log each meal.'}</p>
      </div>
      <button type="button" className="reminder-switch" role="switch" aria-checked={enabled} aria-labelledby="reminder-name"
        disabled={busy || (install && !enabled)} onClick={() => update(enabled ? 'off' : 'on')}>
        <motion.span initial={false} animate={{ x: enabled ? 21 : 0 }} transition={reduced ? { duration: 0 } : spring} />
      </button>
    </div>
    <ul className="reminder-times" aria-label="Daily reminder times">
      {meals.map(([hour, minute], i) => <li key={hour}>
        <span>{['Breakfast', 'Lunch', 'Evening snacks', 'Dinner'][i]}</span>
        <time dateTime={String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0')}>
          {hour % 12 || 12}:{String(minute).padStart(2, '0')} {hour < 12 ? 'AM' : 'PM'}
        </time>
      </li>)}
    </ul>
    {busy && <span role="status">{checking ? 'Checking…' : 'Saving…'}</span>}
    {install && !enabled && <p>In Safari, tap Share → Add to Home Screen, then open NutriScan from there to enable notifications.</p>}
    {device?.mode === 'timer' && <p>Reminders work while NutriScan is open. Update the app for background notifications.</p>}
    {enabled && <div className="reminder-actions">
      <motion.button type="button" className="reminder-test" disabled={busy} onClick={() => update('test')}
        whileTap={reduced ? undefined : { scale: .95 }} transition={spring}>
        <span aria-hidden="true">🔔</span>Test notification
      </motion.button>
      {device.mode === 'android' && device.exact === false &&
        <motion.button type="button" className="reminder-exact" disabled={busy} onClick={() => update('exact')}
          whileTap={reduced ? undefined : { scale: .95 }} transition={spring}>
          <span aria-hidden="true">⏰</span>Allow exact alarms
        </motion.button>}
    </div>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
