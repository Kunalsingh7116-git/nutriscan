import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import api from '../utils/api';
import Reminder from './Reminder';

jest.mock('../utils/api', () => ({ get: jest.fn(), put: jest.fn(), post: jest.fn(), delete: jest.fn() }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { user_id: 'demo' }, setUser: jest.fn() }) }));
jest.mock('../hooks/useReducedMotion', () => () => true);

test('request permission only on opt-in, schedule automatically, test push and unsubscribe', async () => {
  const endpoint = 'https://fcm.googleapis.com/fcm/send/example';
  const sub = { endpoint, toJSON: () => ({ endpoint }), unsubscribe: jest.fn(async () => true) };
  const manager = { getSubscription: async () => null, subscribe: jest.fn(async () => sub) };
  window.isSecureContext = true;
  window.Notification = { permission: 'default', requestPermission: jest.fn().mockResolvedValueOnce('denied').mockResolvedValue('granted') };
  const showNotification = jest.fn().mockResolvedValue(undefined);
  delete window.PushManager;
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {
    register: jest.fn(), ready: Promise.resolve({ pushManager: manager, showNotification }),
  } });
  api.get.mockResolvedValue({ data: { publicKey: 'AQID' } });
  api.put.mockImplementation(async (_, { zone }) => ({ data: { enabled: true, zone } }));
  render(<Reminder />);
  expect(Notification.requestPermission).not.toHaveBeenCalled();
  const toggle = screen.getByRole('switch');
  await waitFor(() => expect(toggle).toBeEnabled());
  fireEvent.click(toggle);
  expect(Notification.requestPermission).toHaveBeenCalledTimes(1);
  await screen.findByRole('alert');
  expect(toggle).toHaveAttribute('aria-checked', 'false');
  expect(api.put).not.toHaveBeenCalled();
  expect(screen.queryByLabelText(/Reminder time/)).not.toBeInTheDocument();
  fireEvent.click(toggle);
  const test = await screen.findByText('Test notification');
  expect(manager.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
  expect(api.put).toHaveBeenCalledWith('/push', { endpoint, zone: expect.any(String) });
  expect(navigator.serviceWorker.register).toHaveBeenCalledWith('/sw.js');
  expect(showNotification).toHaveBeenCalledWith(expect.stringContaining('Active'), expect.objectContaining({ tag: 'meal-welcome' }));
  expect(screen.queryByText(/Allow exact alarms/)).toBeNull();
  fireEvent.click(test);
  await waitFor(() => expect(toggle).toBeEnabled());
  expect(api.post).toHaveBeenCalledWith('/push/test', { endpoint });
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
  expect(sub.unsubscribe).toHaveBeenCalled();
});

test('Android bridge schedules, restores and cancels without any web notification APIs', async () => {
  delete window.Notification;
  let enabled = false;
  let exact = false;
  window.NutriScanReminders = { send: jest.fn(action => {
    if (action === 'exact') exact = true;
    if (action === 'enable') enabled = true;
    if (action === 'disable') enabled = false;
    window.dispatchEvent(new CustomEvent('nutriscan:alarm', { detail: { enabled, action, allowed: true, exact } }));
  }) };
  const page = render(<Reminder />);
  const toggle = screen.getByRole('switch');
  await waitFor(() => expect(toggle).toBeEnabled());
  fireEvent.click(toggle);
  await screen.findByText(/Allow exact alarms/);
  fireEvent.click(screen.getByText('Test notification'));
  await waitFor(() => expect(toggle).toBeEnabled());
  expect(window.NutriScanReminders.send).toHaveBeenCalledWith('test');
  fireEvent.click(screen.getByText('Allow exact alarms'));
  await waitFor(() => expect(screen.queryByText('Allow exact alarms')).toBeNull());
  expect(window.NutriScanReminders.send).toHaveBeenCalledWith('exact');
  expect(toggle).toHaveAttribute('aria-checked', 'true');
  page.unmount();
  render(<Reminder />);
  await screen.findByText('Test notification');
  fireEvent.click(screen.getByRole('switch'));
  await waitFor(() => expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false'));
  expect(enabled).toBe(false);
  delete window.NutriScanReminders;
});

test('iOS Capacitor uses four local calendar triggers and a separate immediate welcome', async () => {
  const plugin = {
    getPending: async () => ({ notifications: [] }), checkPermissions: async () => ({ display: 'prompt' }),
    requestPermissions: jest.fn(async () => ({ display: 'granted' })), cancel: jest.fn(), schedule: jest.fn(),
  };
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { LocalNotifications: plugin } };
  render(<Reminder />);
  const toggle = screen.getByRole('switch');
  await waitFor(() => expect(toggle).toBeEnabled());
  fireEvent.click(toggle);
  await screen.findByText('Test notification');
  expect(plugin.schedule.mock.calls[0][0].notifications.map(n => n.schedule.on)).toEqual([
    { hour: 9, minute: 0 }, { hour: 13, minute: 30 }, { hour: 17, minute: 30 }, { hour: 21, minute: 0 },
  ]);
  expect(plugin.schedule.mock.calls[1][0].notifications[0].schedule).toBeUndefined();
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
  expect(plugin.cancel).toHaveBeenCalledTimes(2);
  delete window.Capacitor;
});

test('legacy WebView has a reversible foreground-only choice without false push errors', async () => {
  render(<Reminder />);
  const toggle = screen.getByRole('switch');
  await waitFor(() => expect(toggle).toBeEnabled());
  fireEvent.click(toggle);
  await screen.findByText(/while NutriScan is open/);
  expect(toggle).toHaveAttribute('aria-checked', 'true');
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
  expect(screen.queryByRole('alert')).toBeNull();
});

test('Cordova schedules four local meal times and cancels only its own ids', async () => {
  const local = {
    hasPermission: done => done(true), getScheduledIds: done => done([]),
    requestPermission: done => done(true), cancel: jest.fn((keys, done) => done()),
    schedule: jest.fn((notes, done) => done()),
  };
  window.cordova = { plugins: { notification: { local } } };
  render(<Reminder />);
  const toggle = screen.getByRole('switch');
  await waitFor(() => expect(toggle).toBeEnabled());
  fireEvent.click(toggle);
  await screen.findByText('Test notification');
  expect(local.schedule.mock.calls[0][0]).toHaveLength(4);
  expect(local.schedule.mock.calls[0][0][2].trigger.every).toEqual({ hour: 17, minute: 30 });
  expect(local.schedule.mock.calls[1][0].title).toMatch(/Active/);
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
  expect(local.cancel).toHaveBeenLastCalledWith([7100, 7101, 7102, 7103], expect.any(Function));
  delete window.cordova;
});
