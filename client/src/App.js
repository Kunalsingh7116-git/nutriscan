import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import SessionWelcome from './components/SessionWelcome';
import { routeLoaders } from './utils/routeLoaders';
const Register = lazy(routeLoaders.register);
const Dashboard = lazy(routeLoaders.dashboard);
const FoodProducts = lazy(routeLoaders.library);
const LogFood = lazy(routeLoaders.manual);
const PhotoLog = lazy(routeLoaders.photo);
const Alerts = lazy(routeLoaders.alerts);
const Profile = lazy(routeLoaders.profile);
const EditProfile = lazy(routeLoaders.editProfile);
const AccountSettings = lazy(routeLoaders.accountSettings);

function SessionStatus() {
  const { authError, retryAuth } = useAuth();
  return <div className="loading" role="status">{authError
    ? <><p>Your session couldn’t load. Please try again.</p><button type="button" className="btn btn-primary" onClick={retryAuth}>Try again</button></>
    : <><div className="spinner" />Loading...</>}</div>;
}

function PrivateRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <SessionStatus />;
  return user ? children : <Navigate to="/login" />;
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <SessionStatus />;
  return user ? <Navigate to="/dashboard" /> : children;
}

function AccountRoute({ children }) {
  const { user } = useAuth();
  return user?.isGuest ? <Navigate to="/profile" replace /> : children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <SessionWelcome>
        <Suspense fallback={<div className="loading" role="status"><div className="spinner" />Loading...</div>}>
        <Routes>
          <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
          <Route path="/auth/google" element={<PublicRoute><Login /></PublicRoute>} />
          <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
          <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
            <Route index element={<Navigate to="/dashboard" />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="food-products" element={<FoodProducts />} />
            <Route path="log-food" element={<PhotoLog />} />
            <Route path="log-food/manual" element={<LogFood />} />
            <Route path="alerts" element={<Alerts />} />
            <Route path="profile" element={<Profile />} />
            <Route path="profile/edit" element={<AccountRoute><EditProfile /></AccountRoute>} />
            <Route path="profile/account" element={<AccountRoute><AccountSettings /></AccountRoute>} />
          </Route>
        </Routes>
        </Suspense>
        </SessionWelcome>
      </BrowserRouter>
    </AuthProvider>
  );
}
