import '@testing-library/jest-dom';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RouteLoading, { LoadSlot } from './RouteLoading';
import { Placeholder } from './Skeleton';

test.each([
  ['/dashboard', '.ns-ring', 1],
  ['/dashboard', '.ns-tile', 4],
  ['/dashboard', '.ns-pair .ns-panel', 2],
  ['/log-food', '.ns-day', 7],
  ['/food-products', '.ns-photo', 4],
  ['/alerts', '.ns-item', 3],
  ['/profile', '.ns-identity', 1],
  ['/profile/health', '.ns-item', 3]
])('%s renders %s without generic progress text', (path, selector, count) => {
  const { container } = render(<MemoryRouter initialEntries={[path]}><RouteLoading /></MemoryRouter>);
  expect(container.querySelectorAll(selector)).toHaveLength(count);
  expect(container.querySelector('.spinner, .logo-welcome')).toBeNull();
  expect(container.textContent).not.toMatch(/loading/i);
});

test('scan renders a readable status and macro breakdown', () => {
  const { container } = render(<Placeholder kind="scan" />);
  expect(screen.getByText('Scanning your meal...')).toBeVisible();
  expect(container.querySelectorAll('.ns-macro')).toHaveLength(4);
});

test('quick refetch cancels the old fade without duplicating content', () => {
  jest.useFakeTimers();
  const slot = pending => <LoadSlot kind="alerts" pending={pending}><button>Open</button></LoadSlot>;
  const view = render(slot(true));
  view.rerender(slot(false));
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(screen.queryByRole('status')).toBeNull();
  view.rerender(slot(true));
  act(() => jest.advanceTimersByTime(200));
  expect(screen.getByRole('status')).toBeVisible();
  view.rerender(slot(false));
  act(() => jest.advanceTimersByTime(200));
  expect(view.container.querySelector('[data-skeleton]')).toBeNull();
  jest.useRealTimers();
});
