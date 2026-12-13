import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { PlaceholderPage } from './components/PlaceholderPage';
import { AdminRoute, ProtectedRoute } from './features/auth/guards';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { DashboardPage } from './features/events/DashboardPage';

/** The route table. The providers and the router are added by main.tsx. */
export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route
            path="/bookings"
            element={
              <PlaceholderPage title="My Bookings" note="Your tickets will be listed here soon." />
            }
          />
          <Route element={<AdminRoute />}>
            <Route
              path="/admin"
              element={<PlaceholderPage title="Admin" note="Event management is coming soon." />}
            />
          </Route>
          <Route
            path="*"
            element={
              <PlaceholderPage title="Page not found" note="Nothing lives at this address." />
            }
          />
        </Route>
      </Route>
    </Routes>
  );
}
