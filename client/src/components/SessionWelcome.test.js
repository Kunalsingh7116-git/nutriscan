import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import SessionWelcome from './SessionWelcome';
import RouteLoading from './RouteLoading';

function TestApp({ auth, data, cancel }) {
  return <StrictMode><SessionWelcome>
    {auth && <RouteLoading />}
    {data && <RouteLoading cancelLabel={cancel && 'Cancel scan'} onCancel={cancel} />}
    <h1>Dashboard</h1>
  </SessionWelcome></StrictMode>;
}
function advance(ms) { act(() => { jest.advanceTimersByTime(ms); }); }
function finish() { advance(32); advance(250); }
beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
  window.matchMedia = () => ({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() });
});
afterEach(() => { jest.useRealTimers(); });

test('one cloud splash spans initial auth and data, then permanently releases ordinary waits', () => {
  const { container, rerender } = render(<TestApp auth />);
  const splash = screen.getByRole('status', { name: 'Opening NutriScan' });
  expect(container.querySelector('.session-pages')).toHaveAttribute('inert');
  expect(container.querySelectorAll('.logo-welcome .entry-sticker')).toHaveLength(4);
  expect(screen.getByText('Your meals. Your nutrition.')).toBeVisible();
  advance(20000);
  rerender(<TestApp auth data />);
  rerender(<TestApp data />);
  advance(10000);
  expect(screen.getByRole('status')).toBe(splash);
  expect(container.querySelector('.spinner, .loading')).toBeNull();
  rerender(<TestApp />);
  advance(32);
  expect(container.querySelector('.logo-welcome')).toHaveAttribute('data-leaving');
  rerender(<TestApp auth />);
  advance(500);
  expect(document.querySelector('[data-skeleton]')).toBeVisible();
  expect(container.querySelector('.session-pages')).not.toHaveAttribute('inert');
  rerender(<TestApp />);
  finish();
  expect(container.querySelector('.logo-welcome')).toBeNull();
  expect(screen.getByRole('heading')).toBeVisible();
});

test('a new wait after navigation retains cancellation without replay on visibility changes', () => {
  const cancel = jest.fn();
  const { rerender } = render(<TestApp />);
  finish();
  fireEvent(document, new Event('visibilitychange'));
  expect(screen.queryByRole('status')).toBeNull();
  rerender(<TestApp data cancel={cancel} />);
  expect(document.querySelector('[data-skeleton] .ns-sk')).toBeTruthy();
  expect(screen.queryByText('Your meals. Your nutrition.')).toBeNull();
  expect(screen.getByRole('heading')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel scan' }));
  expect(cancel).toHaveBeenCalledTimes(1);
  rerender(<TestApp />);
  finish();
  expect(screen.queryByRole('status')).toBeNull();
});

test('the splash still fades with a legacy preference and device motion reduction', () => {
  localStorage.setItem('ns_motion', 'reduced');
  window.matchMedia = () => ({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() });
  const { rerender } = render(<TestApp auth />);
  advance(3000);
  expect(screen.getByText('NutriScan')).toBeVisible();
  rerender(<TestApp />);
  advance(32);
  expect(document.querySelector('.logo-welcome')).toHaveAttribute('data-leaving');
  advance(250);
  expect(document.querySelector('.logo-welcome')).toBeNull();
  expect(screen.getByRole('heading')).toBeVisible();
});

test('only a hidden to visible transition reopens the sky, even while data is pending', () => {
  const hidden = jest.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const { rerender, container } = render(<TestApp />);
  finish();
  rerender(<TestApp data />);
  fireEvent.focus(window);
  fireEvent(document, new Event('visibilitychange'));
  expect(container.querySelector('.logo-welcome')).toBeNull();
  hidden.mockReturnValue(true);
  fireEvent(document, new Event('visibilitychange'));
  expect(container.querySelector('.logo-welcome')).toBeNull();
  hidden.mockReturnValue(false);
  fireEvent(document, new Event('visibilitychange'));
  expect(screen.getByRole('status', { name: 'Opening NutriScan' })).toBeVisible();
  advance(880);
  advance(250);
  expect(container.querySelector('.logo-welcome')).toBeNull();
  expect(document.querySelector('[data-skeleton]')).toBeVisible();
  hidden.mockRestore();
});

test('Capacitor waits for backgrounding and cleans up its listener', async () => {
  let notify;
  const remove = jest.fn();
  window.Capacitor = { isNativePlatform: () => true, Plugins: { App: {
    addListener: jest.fn((name, callback) => { notify = callback; return Promise.resolve({ remove }); }),
  } } };
  const view = render(<TestApp />);
  finish();
  await act(async () => {});
  expect(window.Capacitor.Plugins.App.addListener).toHaveBeenCalledWith('appStateChange', expect.any(Function));
  act(() => notify({ isActive: true }));
  expect(screen.queryByRole('status')).toBeNull();
  act(() => { notify({ isActive: false }); notify({ isActive: true }); });
  expect(screen.getByRole('status', { name: 'Opening NutriScan' })).toBeVisible();
  view.unmount();
  expect(remove).toHaveBeenCalledTimes(1);
  delete window.Capacitor;
});

test('the Android lifecycle signal reopens the splash without resetting the route', () => {
  const agent = jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('NutriScanAndroid NutriScanLifecycle');
  const view = render(<TestApp />);
  finish();
  const page = screen.getByRole('heading');
  fireEvent(window, new Event('nutriscan:resume'));
  expect(screen.getByRole('status', { name: 'Opening NutriScan' })).toBeVisible();
  advance(900);
  advance(240);
  expect(screen.getByRole('heading')).toBe(page);
  view.unmount();
  agent.mockRestore();
});
