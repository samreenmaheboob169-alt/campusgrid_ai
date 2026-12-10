import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './api/AuthContext';
import { LanguageProvider } from './i18n/LanguageContext';
import { AppShell } from './components/AppShell';
import { WelcomePage } from './pages/WelcomePage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { EnergyMonitoringPage } from './pages/EnergyMonitoringPage';
import { ClassroomsPage } from './pages/ClassroomsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { AlertDetailPage } from './pages/AlertDetailPage';
import { ForecastingPage } from './pages/ForecastingPage';
import { SolarPumpsPage } from './pages/SolarPumpsPage';
import { ReportsPage } from './pages/ReportsPage';
import { UsersPage } from './pages/UsersPage';
import { SettingsPage } from './pages/SettingsPage';
import { MobileCheckoutPage } from './pages/MobileCheckoutPage';
import { CampusEnergyMapPage } from './pages/CampusEnergyMapPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode; requiredPerm?: string }> = ({
  children,
  requiredPerm,
}) => {
  const { user, loading, hasPermission } = useAuth();
  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading CampusGrid AI...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (requiredPerm && !hasPermission(requiredPerm)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <AppShell>{children}</AppShell>;
};

export function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<WelcomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/checkout/:roomId" element={<MobileCheckoutPage />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/campus-map"
              element={
                <ProtectedRoute>
                  <CampusEnergyMapPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/energy"
              element={
                <ProtectedRoute>
                  <EnergyMonitoringPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/classrooms"
              element={
                <ProtectedRoute>
                  <ClassroomsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/alerts/:id"
              element={
                <ProtectedRoute>
                  <AlertDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/forecasting"
              element={
                <ProtectedRoute>
                  <ForecastingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/solar-pumps"
              element={
                <ProtectedRoute>
                  <SolarPumpsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute>
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/users"
              element={
                <ProtectedRoute requiredPerm="manage_users">
                  <UsersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute requiredPerm="manage_settings">
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}

export default App;
