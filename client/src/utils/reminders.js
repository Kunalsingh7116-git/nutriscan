import api from './api';

const meals = [
  [9, 0, 'Nashta ho gaya? 🥞 Snap your breakfast!'],
  [13, 30, 'Lunch break! 🍛 Take a quick photo of your plate.'],
  [17, 30, 'Chai ke saath kuch chatpata? ☕ Log your evening snack!'],
  [21, 0, 'Dinner time! 🌙 Snap your last meal of the day.'],
];
const welcome = {
  title: 'NutriScan Reminders Active! 🔥',
  body: 'Hum aapko breakfast, lunch, chai-snacks aur dinner par yaad dila denge!',
};
const denied = () => new Error('permission');
const ids = meals.map((_, i) => ({ id: 7100 + i }));
const fallbackKey = id => 'ns:meal-reminders:' + id;
export const toast = detail => window.dispatchEvent(new CustomEvent('nutriscan:toast', { detail }));

function android(action) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('bridge')), 60000);
    function finish(error, value) {
      clearTimeout(timer);
      window.removeEventListener('nutriscan:alarm', reply);
      if (error) reject(error);
      else resolve(value);
    }
    function reply({ detail }) {
      if (detail?.action !== action) return;
      if (detail.failed) return finish(new Error('bridge'));
      if (!detail.allowed && ['enable', 'test'].includes(action)) return finish(denied());
      finish(null, detail);
    }
    window.addEventListener('nutriscan:alarm', reply);
    try { window.NutriScanReminders.send(action); } catch (err) { finish(err); }
  });
}

function capacitorPlugin() {
  const cap = window.Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  if (cap.Plugins?.LocalNotifications) return cap.Plugins.LocalNotifications;
  if (!cap.isPluginAvailable?.('LocalNotifications') || !cap.nativePromise) return null;
  // Remote pages in Capacitor can have only the native bridge, without the JS proxy.
  const methods = ['getPending', 'checkPermissions', 'requestPermissions', 'schedule', 'cancel', 'createChannel'];
  return Object.fromEntries(methods.map(method => [method, options =>
    cap.nativePromise('LocalNotifications', method, options || {})]));
}

function nativeEngine() {
  if (window.NutriScanReminders?.send) return 'android';
  if (capacitorPlugin()) return 'capacitor';
  return null;
}

async function capacitor(action) {
  const plugin = capacitorPlugin();
  if (action === 'disable') {
    await plugin.cancel({ notifications: ids });
    return null;
  }
  if (action === 'status') {
    if ((await plugin.checkPermissions()).display !== 'granted') return null;
    const { notifications } = await plugin.getPending();
    return ids.every(({ id }) => notifications.some(n => n.id === id)) ? { mode: 'capacitor' } : null;
  }
  if (action === 'enable') {
    if ((await plugin.requestPermissions()).display !== 'granted') throw denied();
    if (window.Capacitor.getPlatform?.() === 'android') {
      await plugin.createChannel({ id: 'meals', name: 'Meal reminders', importance: 4 });
    }
    await plugin.cancel({ notifications: ids });
    await plugin.schedule({ notifications: meals.map(([hour, minute, body], i) => ({
      ...ids[i], title: 'NutriScan', body, channelId: 'meals',
      schedule: { on: { hour, minute }, repeats: true, allowWhileIdle: true },
    })) });
  }
  await plugin.schedule({ notifications: [{ id: 7104, ...welcome, channelId: 'meals', silent: false }] });
  return { mode: 'capacitor' };
}

async function native(mode, action) {
  if (mode === 'capacitor') return capacitor(action);
  const state = await android(action);
  return state.enabled && state.allowed ? { mode, exact: state.exact } : null;
}

let worker;
export async function registerReminders() {
  const sw = navigator.serviceWorker;
  if (!sw?.register || nativeEngine()) return null;
  if (!worker) {
    worker = Promise.resolve(sw.register('/sw.js')).then(() => sw.ready)
      .catch(error => { worker = null; throw error; });
  }
  return worker;
}

export function needsInstallation() {
  return !nativeEngine() && !window.cordova && !window.Capacitor?.isNativePlatform?.() &&
    navigator.standalone === false && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) &&
    /Version\/.*Safari\//.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
}

function display(registration, { title, body }, tag = 'meal-welcome') {
  return registration.showNotification(title, { body, tag, icon: '/leaf.svg', badge: '/leaf.svg' });
}

async function saveSubscription(sub, zone) {
  await api.put('/push', { ...sub.toJSON(), zone });
  return { mode: 'push', sub };
}

export async function restoreReminders(id, zone) {
  const mode = nativeEngine();
  if (mode) return native(mode, 'status');
  if (localStorage.getItem(fallbackKey(id))) return { mode: 'timer' };
  if (window.Notification?.permission !== 'granted') return null;
  const reg = await navigator.serviceWorker?.getRegistration?.();
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) return null;
  const { data } = await api.post('/push/status', { endpoint: sub.endpoint });
  if (!data.enabled) return null;
  if (data.legacy || data.zone !== zone) return saveSubscription(sub, zone);
  return { mode: 'push', sub };
}

export async function enableReminders(id, zone) {
  const mode = nativeEngine();
  if (mode) {
    const result = await native(mode, 'enable');
    localStorage.removeItem(fallbackKey(id));
    return result;
  }
  // Keep this before any asynchronous work so mobile browsers retain user activation.
  const canAsk = typeof window.Notification?.requestPermission === 'function';
  if (canAsk && await window.Notification.requestPermission() !== 'granted') throw denied();
  const reg = canAsk ? await registerReminders() : null;
  if (!reg?.pushManager?.subscribe) {
    localStorage.setItem(fallbackKey(id), 'on');
    if (reg?.showNotification) await display(reg, welcome).catch(() => {});
    return { mode: 'timer' };
  }
  const { data } = await api.get('/push/key');
  const key = Uint8Array.from(atob(data.publicKey.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0));
  const manager = reg.pushManager;
  let sub = await manager.getSubscription();
  if (sub && new Uint8Array(sub.options?.applicationServerKey).join() !== key.join()) {
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub) sub = await manager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const result = await saveSubscription(sub, zone);
  localStorage.removeItem(fallbackKey(id));
  try { await display(reg, welcome); }
  catch { result.missedWelcome = true; }
  return result;
}

export async function disableReminders(device, id) {
  if (device.mode === 'push') {
    await api.delete('/push', { data: { endpoint: device.sub.endpoint } });
    await device.sub.unsubscribe().catch(() => {});
  } else if (device.mode !== 'timer') {
    await native(device.mode, 'disable');
  }
  localStorage.removeItem(fallbackKey(id));
}

export async function testReminder(device) {
  if (device.mode === 'push') return api.post('/push/test', { endpoint: device.sub.endpoint });
  if (device.mode === 'timer') return timerNotification('Chai ready? ☕ Your reminders are working!');
  return native(device.mode, 'test');
}

export const requestExact = () => android('exact');

async function timerNotification(body) {
  if (window.Notification?.permission === 'granted') {
    try {
      const reg = await registerReminders();
      if (reg?.showNotification) return await display(reg, { title: 'NutriScan', body }, 'meal-local');
    } catch { /* This WebView supports only in-app reminders. */ }
  }
  toast(body);
}

// Unsupported WebViews cannot wake themselves. Keep this listener alive across tab changes.
export function startMealClock(id) {
  const key = fallbackKey(id);
  function tick() {
    if (nativeEngine() || !localStorage.getItem(key)) return;
    const now = new Date();
    const slot = meals.find(([h, m]) => h === now.getHours() && m === now.getMinutes());
    const stamp = now.toDateString() + '-' + now.getHours();
    if (!slot || localStorage.getItem(key) === stamp) return;
    localStorage.setItem(key, stamp);
    timerNotification(slot[2]);
  }
  const timer = setInterval(tick, 30000);
  document.addEventListener('visibilitychange', tick);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', tick);
  };
}
