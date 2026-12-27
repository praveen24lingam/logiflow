import { Route, Routes } from 'react-router';
import { RequireRole } from './auth/RequireRole';
import { AppLayout } from './components/AppLayout';
import { LoginPage } from './pages/public/LoginPage';
import { NotFoundPage } from './pages/public/NotFoundPage';
import { RegisterPage } from './pages/public/RegisterPage';
import { HomeRedirect, StartPlaceholder } from './pages/StartPlaceholder';

export function AppRouter() {
  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route
          path="/shipments"
          element={
            <RequireRole roles={['CUSTOMER']}>
              <StartPlaceholder title="Your shipments" />
            </RequireRole>
          }
        />
        <Route
          path="/admin/shipments"
          element={
            <RequireRole roles={['ADMIN']}>
              <StartPlaceholder title="Shipments" />
            </RequireRole>
          }
        />
        <Route
          path="/admin/drivers"
          element={
            <RequireRole roles={['ADMIN']}>
              <StartPlaceholder title="Drivers" />
            </RequireRole>
          }
        />
        <Route
          path="/driver"
          element={
            <RequireRole roles={['DRIVER']}>
              <StartPlaceholder title="Current delivery" />
            </RequireRole>
          }
        />
        <Route
          path="/driver/history"
          element={
            <RequireRole roles={['DRIVER']}>
              <StartPlaceholder title="History" />
            </RequireRole>
          }
        />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AppLayout>
  );
}
