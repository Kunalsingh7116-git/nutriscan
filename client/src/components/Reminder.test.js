import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import api from '../utils/api';
import Reminder from './Reminder';

jest.mock('../utils/api', () => ({ get: jest.fn(), put: jest.fn(), post: jest.fn(), delete: jest.fn() }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { user_id: 'demo' }, setUser: jest.fn() }) }));
jest.mock('../hooks/useReducedMotion', () => () => true);

test('request permission only on opt-in, save selected time, test push and unsubscribe', async () => {
  const endpoint = 'https://fcm.googleapis.com/fcm/send/example';
  const sub = { endpoint, toJSON: () => ({ endpoint }), unsubscribe: jest.fn(async () => true) };
  const manager = { getSubscription: async () => null, subscribe: jest.fn(async () => sub) };
  window.isSecureContext = true;
  window.Notification = { permission: 'default', requestPermission: jest.fn().mockResolvedValueOnce('denied').mockResolvedValue('granted') };
  window.PushManager = jest.fn();
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {
    register: jest.fn(), ready: Promise.resolve({ pushManager: manager }),
  } });
  api.get.mockResolvedValue({ data: { publicKey: 'AQID' } });
  api.put.mockImplementation(async (_, { time, zone }) => ({ data: { time, zone } }));
  render(<Reminder />);
  expect(Notification.requestPermission).not.toHaveBeenCalled();
  const toggle = screen.getByRole('switch');
  fireEvent.click(toggle);
  await screen.findByRole('alert');
  expect(toggle).toHaveAttribute('aria-checked', 'false');
  expect(api.put).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText(/Reminder time/));
  fireEvent.click(screen.getByText('35'));
  fireEvent.click(screen.getByText('Done'));
  fireEvent.click(toggle);
  const test = await screen.findByText('Test notification');
  expect(manager.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
  expect(api.put).toHaveBeenCalledWith('/push', expect.objectContaining({ endpoint, time: '13:35' }));
  fireEvent.click(test);
  await waitFor(() => expect(toggle).toBeEnabled());
  expect(api.post).toHaveBeenCalledWith('/push/test', { endpoint });
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
  expect(sub.unsubscribe).toHaveBeenCalled();
});
