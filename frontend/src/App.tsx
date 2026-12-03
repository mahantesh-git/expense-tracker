import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import AdminLedger from './pages/AdminLedger';
import AdminClients from './pages/AdminClients';
import ClientDashboard from './pages/ClientDashboard';
import AdminUserDetail from './pages/AdminUserDetail';
import IPaidPage from './pages/IPaidPage';
import IWasChargedPage from './pages/IWasChargedPage';
import BalancesPage from './pages/BalancesPage';
import ClientRequestsPage from './pages/ClientRequestsPage';
import ProfileSettingsPage from './pages/ProfileSettingsPage';
import PersonalHome from './pages/personal/PersonalHome';
import PersonalSetup from './pages/personal/Setup';
import PersonalSectionDetail from './pages/personal/SectionDetail';
import PersonalHistory from './pages/personal/History';
import { InstallPrompt } from './components/InstallPrompt';
import { Shell } from './components/Shell';
import { startKeepAlive } from './utils/keepAlive';

const PrivateRoute = ({ children, role }: { children: React.ReactNode, role?: 'admin' | 'client' }) => {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (role && user.role !== role) {
    return <Navigate to={user.role === 'admin' ? '/admin' : '/client'} replace />;
  }

  return <>{children}</>;
};

const AppRoutes = () => {
  const { user } = useAuth();

  return (
    <Shell>
      <Routes>
        <Route path="/login" element={!user ? <Login /> : <Navigate to={user.role === 'admin' ? '/admin' : '/client'} />} />

        <Route path="/admin" element={
          <PrivateRoute role="admin">
            <AdminDashboard />
          </PrivateRoute>
        } />

        <Route path="/admin/user/:id" element={
          <PrivateRoute role="admin">
            <AdminUserDetail />
          </PrivateRoute>
        } />

        <Route path="/admin/ledger" element={
          <PrivateRoute role="admin">
            <AdminLedger />
          </PrivateRoute>
        } />

        <Route path="/admin/clients" element={
          <PrivateRoute role="admin">
            <AdminClients />
          </PrivateRoute>
        } />

        <Route path="/client/ledger" element={
          <PrivateRoute role="client">
            <AdminLedger />
          </PrivateRoute>
        } />

        <Route path="/client" element={
          <PrivateRoute role="client">
            <ClientDashboard />
          </PrivateRoute>
        } />

        <Route path="/client/paid" element={
          <PrivateRoute role="client">
            <IPaidPage />
          </PrivateRoute>
        } />

        <Route path="/client/charged" element={
          <PrivateRoute role="client">
            <IWasChargedPage />
          </PrivateRoute>
        } />

        <Route path="/client/balances" element={
          <PrivateRoute role="client">
            <BalancesPage />
          </PrivateRoute>
        } />

        <Route path="/client/requests" element={
          <PrivateRoute role="client">
            <ClientRequestsPage />
          </PrivateRoute>
        } />

        <Route path="/client/settings" element={
          <PrivateRoute role="client">
            <ProfileSettingsPage />
          </PrivateRoute>
        } />

        <Route path="/admin/settings" element={
          <PrivateRoute role="admin">
            <ProfileSettingsPage />
          </PrivateRoute>
        } />

        <Route path="/personal" element={
          <PrivateRoute>
            <PersonalHome />
          </PrivateRoute>
        } />

        <Route path="/personal/setup" element={
          <PrivateRoute>
            <PersonalSetup />
          </PrivateRoute>
        } />

        <Route path="/personal/section/:sectionId" element={
          <PrivateRoute>
            <PersonalSectionDetail />
          </PrivateRoute>
        } />

        <Route path="/personal/history" element={
          <PrivateRoute>
            <PersonalHistory />
          </PrivateRoute>
        } />

        <Route path="/" element={<Navigate to="/login" replace />} />
      </Routes>
    </Shell>
  );
};

const App = () => {
  React.useEffect(() => {
    startKeepAlive();
  }, []);

  return (
    <AuthProvider>
      <Router>
        <AppRoutes />
        <InstallPrompt />
      </Router>
    </AuthProvider>
  );
};

export default App;
