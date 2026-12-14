import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import GoogleSignIn from './GoogleSignIn';
import api from '../utils/api';
import { googleHost, openGoogle, pendingAppState } from '../utils/googleFlow';

jest.mock('../assets/google-logo.svg', () => 'google.svg');
jest.mock('../utils/api', () => ({ get: jest.fn(), post: jest.fn() }));
const mockLogin = jest.fn();
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ login: mockLogin }) }));

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  api.post.mockReset();
  mockLogin.mockReset();
  api.get.mockResolvedValue({ data: { origin: window.location.origin } });
});
afterEach(() => { jest.restoreAllMocks(); delete window.Capacitor; });

function mount(path = '/login', props = {}) {
  return render(<MemoryRouter initialEntries={[path]}><div className="auth-card">
    <input aria-label="Email" /><GoogleSignIn {...props} />
  </div></MemoryRouter>);
}

test('one web request per tap sequence, with a visible disabled spinner', async () => {
  api.post.mockReturnValue(new Promise(() => {}));
  mount('/register', { upgrade: true });
  const button = screen.getByRole('button');
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  fireEvent.click(button);
  expect(button).toBeDisabled();
  expect(button).toHaveTextContent('Connecting to Google...');
  expect(button.querySelector('.spinner')).toBeTruthy();
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith('/auth/google/start', { external: false, upgrade: true }, expect.anything());
});

test('a web redirect consumes the original claim and completes login', async () => {
  sessionStorage.setItem('ns_google_claim', 'original');
  const user = { user_id: 'account' };
  api.post.mockResolvedValue({ status: 200, data: { user } });
  mount('/auth/google');
  expect(screen.getByText(/Verifying Google/)).toBeDisabled();
  await waitFor(() => expect(mockLogin).toHaveBeenCalledWith(user));
  expect(api.post).toHaveBeenCalledWith('/auth/google/claim', { claim: 'original' }, expect.anything());
  expect(sessionStorage.getItem('ns_google_claim')).toBeNull();
});

test('denial is dismissible and technical failures clear on form interaction', async () => {
  sessionStorage.setItem('ns_google_claim', 'original');
  api.post.mockRejectedValueOnce({ response: { status: 400, data: { code: 'GOOGLE_DECLINED' } } })
    .mockRejectedValueOnce({ response: { status: 503, data: { message: 'Service unavailable' } } });
  mount('/auth/google');
  fireEvent.click(await screen.findByText('Dismiss'));
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(screen.getByText('Continue with Google'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Service unavailable');
  fireEvent.click(screen.getByLabelText('Email'));
  expect(screen.queryByRole('alert')).toBeNull();
});

test('Android 1.5 uses the external flow and resume never implies cancellation', async () => {
  jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Android; wv) NutriScanAndroid NutriScanNativeGoogle');
  expect(googleHost()).toBe('android');
  localStorage.setItem('ns_google_return', JSON.stringify({ state: 'mobile', until: Date.now() + 60000 }));
  api.post.mockResolvedValueOnce({ status: 202 }).mockResolvedValueOnce({ status: 200, data: { user: { user_id: 'ok' } } });
  mount('/auth/google');
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/auth/google/claim', { externalState: 'mobile' }, expect.anything()));
  fireEvent.focus(window);
  await waitFor(() => expect(mockLogin).toHaveBeenCalledWith({ user_id: 'ok' }));
  expect(pendingAppState()).toBeNull();
});

test('iOS Safari uses web redirects and Capacitor uses the system browser', async () => {
  jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('iPhone AppleWebKit/605.1.15 Version/18 Mobile/15 Safari/604.1');
  expect(googleHost()).toBe('web');
  const open = jest.fn();
  window.Capacitor = { isNativePlatform: () => true, Plugins: { Browser: { open } } };
  const url = 'https://accounts.google.com/o/oauth2/v2/auth?state=example';
  await openGoogle(googleHost(), { url, state: 'example' });
  expect(open).toHaveBeenCalledWith({ url });
  expect(pendingAppState()).toBe('example');
});
