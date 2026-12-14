import { useEffect, useRef, useState } from 'react';
import { BellRing } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import useReducedMotion from '../hooks/useReducedMotion';
import { spring } from './TabKit';
import {
  disableReminders, enableReminders, needsInstallation, requestExact, restoreReminders, testReminder, toast,
} from '../utils/reminders';

export default function Reminder() {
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
      if (!updating.current && window.NutriScanReminders) refresh();
    }
    window.addEventListener('focus', resume);
    return () => {
      cancelled = true;
      window.removeEventListener('nutriscan:bridge-ready', refresh);
      document.removeEventListener('deviceready', refresh);
      window.removeEventListener('focus', resume);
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
        await requestExact();
      } else if (action === 'off') {
        await disableReminders(device, id);
        setDevice(null);
        toast('Meal reminders turned off.');
      } else {
        const state = await enableReminders(id, zone);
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
        <p>Breakfast at 9 AM, lunch at 1:30 PM, evening snacks at 5:30 PM and dinner at 9 PM.</p>
      </div>
      <button type="button" className="reminder-switch" role="switch" aria-checked={enabled} aria-labelledby="reminder-name"
        disabled={busy || (install && !enabled)} onClick={() => update(enabled ? 'off' : 'on')}>
        <motion.span initial={false} animate={{ x: enabled ? 21 : 0 }} transition={reduced ? { duration: 0 } : spring} />
      </button>
    </div>
    {busy ? <span role="status">{checking ? 'Checking…' : 'Saving…'}</span> :
      enabled && <button type="button" className="text-button reminder-test" onClick={() => update('test')}>Test notification</button>}
    {install && !enabled && <p>In Safari, tap Share → Add to Home Screen, then open NutriScan from there to enable notifications.</p>}
    {device?.mode === 'timer' && <p>Reminders work while NutriScan is open. Update the app for background notifications.</p>}
    {device?.mode === 'android' && !device.exact && <button className="text-button" disabled={busy}
      type="button" onClick={() => update('exact')}>Allow exact alarms to prevent delays</button>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
