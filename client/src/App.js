import React, { lazy, Suspense, useLayoutEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useMatch } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { postAuthPath } from './utils/healthOnboarding';
import Layout from './components/Layout';
import Login from './pages/Login';
import { googleHost, pendingAppState } from './utils/googleFlow';
import RouteLoading from './components/RouteLoading';
import SessionWelcome from './components/SessionWelcome';
import { useMotionPreference } from './hooks/useReducedMotion';
import { routeLoaders } from './utils/routeLoaders';
import Register from './pages/Register';
const Dashboard = lazy(routeLoaders.dashboard);
const FoodProducts = lazy(routeLoaders.library);
const LogFood = lazy(routeLoaders.manual);
const PhotoLog = lazy(routeLoaders.photo);
const Alerts = lazy(routeLoaders.alerts);
const Profile = lazy(routeLoaders.profile);
const HealthSetup = lazy(routeLoaders.health);
const EditProfile = lazy(routeLoaders.editProfile);
const AccountSettings = lazy(routeLoaders.accountSettings);

function SessionStatus() {
  const { authError, retryAuth } = useAuth();
  if (!authError) return <RouteLoading />;
  return <main className="session-retry" role="alert">
    <p>Your session couldn’t load. Please try again.</p>
    <button type="button" className="btn btn-primary" onClick={retryAuth}>Try again</button>
  </main>;
}

function PrivateRoute({ children }) {
  const { user, loading } = useAuth();
  const health = useMatch('/profile/health');
  if (loading) return <SessionStatus />;
  if (!user) return <><RouteLoading /><Navigate to="/login" replace /></>;
  if (!health && !user.hasCompletedOrSkippedHealthProfile) return <><RouteLoading /><Navigate to={postAuthPath(user)} replace /></>;
  return children;
}

function PublicRoute({ children, allowGuest = false }) {
  const { user, loading } = useAuth();
  if (loading) return <SessionStatus />;
  // A cold start after the external picker loads the wrapper's home URL.
  if (window.location.pathname === '/' && (!user || user.isGuest)
    && googleHost() !== 'web' && pendingAppState()) return <><RouteLoading /><Navigate to="/auth/google" replace /></>;
  return user && !(allowGuest && user.isGuest) ? <><RouteLoading /><Navigate to={postAuthPath(user)} replace /></> : children;
}

function GoogleCallback() {
  const { user } = useAuth();
  return user?.isGuest ? <Register /> : <Login />;
}

function AccountRoute({ children }) {
  const { user } = useAuth();
  return user?.isGuest ? <><RouteLoading /><Navigate to="/profile" replace /></> : children;
}

function AccountMotion() {
  const { user } = useAuth();
  const { changePreference } = useMotionPreference();
  useLayoutEffect(() => {
    if (user?.motionPreference) changePreference(user.motionPreference);
  }, [user?.user_id, user?.motionPreference, changePreference]);
  return null;
}

export default function App() {
  return (
    <AuthProvider>
      <AccountMotion />
      <BrowserRouter>
        <SessionWelcome>
        <Suspense fallback={<RouteLoading />}>
        <Routes>
          <Route path="/" element={<PublicRoute><Login key="welcome" welcome /></PublicRoute>} />
          <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
          <Route path="/auth/google" element={<PublicRoute allowGuest><GoogleCallback /></PublicRoute>} />
          <Route path="/register" element={<PublicRoute allowGuest><Register /></PublicRoute>} />
          <Route element={<PrivateRoute><Layout /></PrivateRoute>}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="food-products" element={<FoodProducts />} />
            <Route path="log-food" element={<PhotoLog />} />
            <Route path="log-food/manual" element={<LogFood />} />
            <Route path="alerts" element={<Alerts />} />
            <Route path="profile" element={<Profile />} />
            <Route path="profile/health" element={<HealthSetup />} />
            <Route path="profile/edit" element={<EditProfile />} />
            <Route path="profile/account" element={<AccountRoute><AccountSettings /></AccountRoute>} />
          </Route>
          <Route path="*" element={<><RouteLoading /><Navigate to="/" replace /></>} />
        </Routes>
        </Suspense>
        </SessionWelcome>
      </BrowserRouter>
      <Analytics />
    </AuthProvider>
  );
}
