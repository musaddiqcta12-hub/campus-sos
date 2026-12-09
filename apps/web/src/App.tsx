import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LandingPage } from './pages/LandingPage';
import { ReportPage } from './pages/ReportPage';
import { StatusPage } from './pages/StatusPage';
import { LoginPage } from './pages/LoginPage';
import { VolunteerHomePage } from './pages/VolunteerHomePage';
import { VolunteerAlertPage } from './pages/VolunteerAlertPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminQrPage } from './pages/AdminQrPage';
import { PrivacyPage } from './pages/PrivacyPage';

function NotFound() {
  return (
    <div className="mx-auto max-w-lg py-24 text-center">
      <p className="text-6xl font-black text-sos">404</p>
      <h1 className="mt-4 text-2xl font-black">Page not found</h1>
      <p className="mt-2 text-sm text-muted">This link is not part of CampusSOS.</p>
      <a href="/" className="mt-6 inline-block rounded-xl bg-sos px-5 py-3 text-sm font-bold text-white">
        Back home
      </a>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/r/:zoneCode" element={<ReportPage />} />
          <Route path="/s/:publicId" element={<StatusPage />} />
          <Route path="/volunteer/login" element={<LoginPage mode="volunteer" />} />
          <Route path="/admin/login" element={<LoginPage mode="admin" />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route
            path="/volunteer"
            element={
              <ProtectedRoute>
                <VolunteerHomePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/volunteer/alert/:id"
            element={
              <ProtectedRoute>
                <VolunteerAlertPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute roles={['ADMIN', 'SECURITY']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/qr"
            element={
              <ProtectedRoute roles={['ADMIN', 'SECURITY']}>
                <AdminQrPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
