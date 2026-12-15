import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import Alerts from './Alerts';
import api from '../utils/api';

jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { user_id: 'demo' }, setUser: jest.fn() }) }));
jest.mock('../utils/api', () => ({ get: jest.fn(), post: jest.fn(async () => ({ data: { created: false } })), patch: jest.fn() }));
jest.mock('../components/ui/NumberTicker', () => ({ value }) => <span>{value}</span>);
const entries = [
  { _id: 'a', alert_id: 'a', alert_type: 'High Fat', status: 'Unread', date: '2026-11-26', message: 'Fat reference exceeded.' },
  { _id: 'b', alert_id: 'b', alert_type: 'High Sodium', status: 'Read', date: '2026-11-25', message: 'Sodium reference exceeded.' },
];

test('animated filters retain correct results and counts after marking an alert read', async () => {
  api.get.mockResolvedValue({ data: entries });
  api.patch.mockResolvedValue({ data: {} });
  render(<MemoryRouter><Alerts /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Unread, 1' }));
  expect(screen.getByRole('button', { name: 'Unread, 1' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByRole('heading', { name: 'High Sodium' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Mark High Fat alert/ }));
  expect(await screen.findByRole('heading', { name: 'No unread alerts' })).toBeVisible();
  expect(api.patch).toHaveBeenCalledWith('/alerts/a/read');
  fireEvent.click(screen.getByRole('button', { name: 'Read, 2' }));
  await waitFor(() => expect(screen.getByRole('heading', { name: 'High Fat' })).toBeVisible());
  await waitFor(() => expect(screen.getByRole('heading', { name: 'High Sodium' })).toBeVisible());
});

test('failed read updates preserve the unread count and show recovery feedback', async () => {
  api.get.mockResolvedValue({ data: entries });
  api.patch.mockRejectedValue(new Error('offline'));
  render(<MemoryRouter><Alerts /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: /Mark High Fat alert/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t update this alert');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Unread, 1' })).toBeEnabled());
});

test('each pill resets status and shows only its category in local time order', async () => {
  const items = ['Nutrition tip', 'High Sugar', 'Meal reminder', 'Water goal', 'Hydration tip'].map((alert_type, i) => ({
    alert_type, alert_id: String(i), status: 'Unread', message: 'Entry ' + i,
    createdAt: '2026-12-14T1' + i + ':30:00', mealSlot: i === 2 ? 'snacks' : undefined,
  }));
  api.get.mockResolvedValue({ data: items });
  render(<MemoryRouter><Alerts /></MemoryRouter>);
  await screen.findByText('Entry 0');
  const titles = () => screen.getAllByText(/^Entry /).map(node => node.textContent);
  const select = name => fireEvent.click(screen.getByRole('button', { name }));
  expect(titles()).toEqual(['Entry 4', 'Entry 3', 'Entry 2', 'Entry 1', 'Entry 0']);
  select('Read, 0');
  select('Goals & Streaks');
  expect(titles()).toEqual(['Entry 3', 'Entry 1']);
  expect(screen.queryByRole('switch')).toBeNull();
  select('Meal Reminders');
  expect(screen.getByRole('switch')).toBeVisible();
  await waitFor(() => expect(screen.getByText('Evening snacks reminder')).toBeVisible());
  expect(titles()).toEqual(['Entry 2']);
  select('Tips');
  expect(titles()).toEqual(['Entry 4', 'Entry 0']);
  select('All');
  expect(titles()).toHaveLength(5);
});

test('a temporary daily sync failure still leaves a rotating tip available', async () => {
  api.post.mockRejectedValueOnce(new Error('offline'));
  api.get.mockResolvedValue({ data: [] });
  render(<MemoryRouter><Alerts /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Tips' }));
  expect(await screen.findByText(/Daily tip/)).toBeVisible();
});
