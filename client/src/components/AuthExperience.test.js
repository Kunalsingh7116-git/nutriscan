import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MotionProvider } from '../hooks/useReducedMotion';
import AuthExperience from './AuthExperience';
import Login from '../pages/Login';
import Register from '../pages/Register';
import api from '../utils/api';

const mockLogin = jest.fn();
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ login: mockLogin }) }));
jest.mock('../utils/api', () => ({ post: jest.fn() }));
jest.mock('./GoogleSignIn', () => () => <button type="button">Continue with Google</button>);

let animations;
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); mockLogin.mockClear(); api.post.mockReset();
  window.matchMedia = () => ({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() });
  animations = [];
  Element.prototype.animate = jest.fn(() => {
    const animation = { finished: new Promise(() => {}), cancel: jest.fn() };
    animations.push(animation);
    return animation;
  });
});

test('reduced motion leaves sign-in immediately available', () => {
  render(<MotionProvider><AuthExperience><h1 tabIndex={-1}>Sign in</h1></AuthExperience></MotionProvider>);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  expect(Element.prototype.animate).not.toHaveBeenCalled();
});

test('the restored form submits the same credentials and completes sign-in', async () => {
  const user = { name: { first: 'Test' } };
  api.post.mockResolvedValue({ data: { token: 'test-token', user } });
  render(<MotionProvider><MemoryRouter initialEntries={['/login']}><Routes>
    <Route path="/login" element={<Login />} /><Route path="/dashboard" element={<h1>Dashboard</h1>} />
  </Routes></MemoryRouter></MotionProvider>);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'test@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'example-password' } });
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: 'Sign In', exact: true }));
  expect(await screen.findByText('Signed in successfully.')).toBeVisible();
  expect(mockLogin).not.toHaveBeenCalled();
  expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeVisible();
  expect(api.post).toHaveBeenCalledWith('/auth/login', { email: 'test@example.com', password: 'example-password' }, expect.objectContaining({ signal: expect.anything() }));
  expect(mockLogin).toHaveBeenCalledWith('test-token', user);
});

test('guest sign-in skips validation and disables both submits while pending', async () => {
  const user = { isGuest: true, name: { first: 'Guest' } };
  let finish;
  api.post.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  render(<MotionProvider><MemoryRouter><Routes>
    <Route path="/" element={<Login />} /><Route path="/dashboard" element={<h1>Dashboard</h1>} />
  </Routes></MemoryRouter></MotionProvider>);
  const guest = screen.getByRole('button', { name: 'Continue as Guest' });
  const signIn = screen.getByRole('button', { name: 'Sign In', exact: true });
  fireEvent.click(guest);
  expect(guest).toBeDisabled();
  expect(signIn).toBeDisabled();
  fireEvent.click(guest);
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith('/auth/guest', null, expect.objectContaining({ signal: expect.anything() }));
  finish({ data: { token: 'guest-token', user } });
  expect(await screen.findByText('Guest session ready.')).toBeVisible();
  expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeVisible();
  expect(mockLogin).toHaveBeenCalledWith('guest-token', user);
});

test('first-time guests give their name before an account is created', async () => {
  api.post.mockResolvedValueOnce({ data: { needsName: true } })
    .mockResolvedValueOnce({ data: { token: 'guest-token', user: { isGuest: true } } });
  render(<MotionProvider><MemoryRouter><Login /></MemoryRouter></MotionProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Continue as Guest' }));
  expect(await screen.findByRole('heading', { name: 'What should we call you?' })).toBeVisible();
  const name = screen.getByLabelText('Display name');
  expect(name).toHaveFocus();
  expect(mockLogin).not.toHaveBeenCalled();
  fireEvent.change(name, { target: { value: 'First Guest' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue as Guest' }));
  expect(await screen.findByText('Guest session ready.')).toBeVisible();
  expect(api.post).toHaveBeenNthCalledWith(2, '/auth/guest', { name: 'First Guest', motionPreference: 'system' },
    expect.objectContaining({ signal: expect.anything() }));
});

test('login validates inline and maps credential, network, and rate-limit failures', async () => {
  api.post.mockRejectedValueOnce({ response: { status: 400 } })
    .mockRejectedValueOnce(new Error('Network Error'))
    .mockRejectedValueOnce({ response: { status: 429 } });
  render(<MotionProvider><MemoryRouter><Login /></MemoryRouter></MotionProvider>);
  const email = screen.getByLabelText('Email');
  const password = screen.getByLabelText('Password');
  const submit = screen.getByRole('button', { name: 'Sign In', exact: true });
  fireEvent.click(submit);
  expect(email).toHaveFocus();
  expect(email).toHaveAccessibleDescription('Enter your email address.');
  expect(password).toHaveAccessibleDescription('Enter your password.');
  fireEvent.change(email, { target: { value: 'invalid' } });
  fireEvent.click(submit);
  expect(email).toHaveAccessibleDescription('Enter a valid email address.');
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.change(email, { target: { value: 'user@example.com' } });
  fireEvent.change(password, { target: { value: 'wrong' } });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password).toHaveAttribute('type', 'text');
  fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
  expect(password).toHaveAttribute('type', 'password');
  expect(api.post).not.toHaveBeenCalled();
  for (const feedback of [/email address or password is incorrect/, /Check your connection/, /Too many attempts/]) {
    fireEvent.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent(feedback);
  }
});

test('signup sends only email first and requires the emailed code to create an account', async () => {
  const email = 'audit@example.test';
  const user = { name: { first: 'Audit' } };
  api.post.mockResolvedValueOnce({ status: 202 }).mockResolvedValueOnce({ data: { token: 'test-token', user } });
  render(<MotionProvider><MemoryRouter initialEntries={['/register']}><Routes>
    <Route path="/register" element={<Register />} /><Route path="/dashboard" element={<h1>Dashboard</h1>} />
  </Routes></MemoryRouter></MotionProvider>);
  const values = { 'First name': 'Audit', 'Last name': 'Example', Email: email, Password: 'synthetic-test-password', 'Date of birth': '1999-01-01' };
  for (const [label, value] of Object.entries(values)) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
  const code = await screen.findByLabelText('Verification code');
  expect(api.post).toHaveBeenNthCalledWith(1, '/auth/register/code', { email });
  expect(mockLogin).not.toHaveBeenCalled();
  fireEvent.change(code, { target: { value: '12345678' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeVisible();
  expect(api.post).toHaveBeenNthCalledWith(2, '/auth/register', expect.objectContaining({ email, code: '12345678' }));
});

test('password recovery sends a code before accepting a new password', async () => {
  const email = 'audit@example.test';
  api.post.mockResolvedValueOnce({ status: 202 }).mockResolvedValueOnce({ status: 204 });
  render(<MotionProvider><MemoryRouter><Login /></MemoryRouter></MotionProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.click(screen.getByRole('button', { name: 'Send recovery code' }));
  const code = await screen.findByLabelText('Verification code');
  fireEvent.change(code, { target: { value: '12345678' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'synthetic-new-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
  expect(await screen.findByText('Your password was changed. Sign in with your new password.')).toBeVisible();
  expect(api.post).toHaveBeenNthCalledWith(1, '/auth/password-reset/code', { email }, expect.objectContaining({ signal: expect.anything() }));
  expect(api.post).toHaveBeenNthCalledWith(2, '/auth/password-reset', { email, password: 'synthetic-new-password', code: '12345678' }, expect.objectContaining({ signal: expect.anything() }));
});

test.each([
  [400, 'GOOGLE_SIGN_IN', 'This account uses Google Sign-In.'],
  [400, 'ACCOUNT_NOT_FOUND', 'No NutriScan account was found for this email.'],
  [503, 'ACCOUNT_EMAIL_UNAVAILABLE', 'Email delivery isn’t set up yet.'],
])('recovery preserves the %s %s message without advancing', async (status, code, message) => {
  api.post.mockRejectedValueOnce({ response: { status, data: { code, message } } });
  render(<MotionProvider><MemoryRouter><Login /></MemoryRouter></MotionProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'fixture@example.test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send recovery code' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.queryByLabelText('Verification code')).not.toBeInTheDocument();
  expect(Boolean(screen.queryByRole('link', { name: 'Contact support' }))).toBe(status === 503);
});

test('email outages keep recovery on the email step and allow returning to sign-in', async () => {
  api.post.mockRejectedValueOnce({ response: { status: 503 } });
  render(<MotionProvider><MemoryRouter><Login /></MemoryRouter></MotionProvider>);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'audit@example.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'synthetic-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
  expect(screen.getByRole('heading', { name: 'Reset your password' })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Send recovery code' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t send a recovery code.');
  expect(screen.getByRole('link', { name: 'Contact support' })).toHaveAttribute('href', '/about#contact');
  expect(screen.queryByLabelText('Verification code')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Back to sign-in' }));
  expect(screen.getByRole('heading', { name: 'Welcome back' })).toHaveFocus();
  expect(screen.getByLabelText('Email')).toHaveValue('audit@example.test');
  expect(screen.getByLabelText('Password')).toHaveValue('');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
