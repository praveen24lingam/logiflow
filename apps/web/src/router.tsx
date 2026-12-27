import { Route, Routes } from 'react-router';
import { RequireRole } from './auth/RequireRole';
import { AppLayout } from './components/AppLayout';
import { AdminAuditLogPage } from './pages/admin/AdminAuditLogPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminDriversPage } from './pages/admin/AdminDriversPage';
import { AdminFailedJobsPage } from './pages/admin/AdminFailedJobsPage';
import { AdminSentEmailsPage } from './pages/admin/AdminSentEmailsPage';
import { AdminShipmentsPage } from './pages/admin/AdminShipmentsPage';
import { BookShipmentPage } from './pages/customer/BookShipmentPage';
import { CustomerShipmentsPage } from './pages/customer/CustomerShipmentsPage';
import { DriverCurrentPage } from './pages/driver/DriverCurrentPage';
import { DriverHistoryPage } from './pages/driver/DriverHistoryPage';
import { HomePage } from './pages/public/HomePage';
import { LoginPage } from './pages/public/LoginPage';
import { NotFoundPage } from './pages/public/NotFoundPage';
import { RegisterPage } from './pages/public/RegisterPage';
import { WaybillPage } from './pages/shared/WaybillPage';

export function AppRouter() {
  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route
          path="/shipments"
          element={
            <RequireRole roles={['CUSTOMER']}>
              <CustomerShipmentsPage />
            </RequireRole>
          }
        />
        <Route
          path="/shipments/new"
          element={
            <RequireRole roles={['CUSTOMER']}>
              <BookShipmentPage />
            </RequireRole>
          }
        />
        <Route
          path="/shipments/:shipmentId"
          element={
            <RequireRole roles={['CUSTOMER', 'ADMIN', 'DRIVER']}>
              <WaybillPage />
            </RequireRole>
          }
        />
        <Route
          path="/admin/dashboard"
          element={
            <RequireRole roles={['ADMIN']}>
              <AdminDashboardPage />
            </RequireRole>
          }
        />
        <Route
          path="/admin/audit-log"
          element={
            <RequireRole roles={['ADMIN']}>
              <AdminAuditLogPage />
            </RequireRole>
          }
        />
        <Route
          path="/admin/shipments"
          element={
            <RequireRole roles={['ADMIN']}>
              <AdminShipmentsPage />
            </RequireRole>
          }
        />
        <Route
          path="/admin/drivers"
          element={
            <RequireRole roles={['ADMIN']}>
              <AdminDriversPage />
            </RequireRole>
          }
        />
        <Route
          path="/admin/failed-jobs"
          element={
            <RequireRole roles={['ADMIN']}>
              <AdminFailedJobsPage />
            </RequireRole>
          }
        />
        <Route
          path="/admin/sent-emails"
          element={
            <RequireRole roles={['ADMIN']}>
              <AdminSentEmailsPage />
            </RequireRole>
          }
        />
        <Route
          path="/driver"
          element={
            <RequireRole roles={['DRIVER']}>
              <DriverCurrentPage />
            </RequireRole>
          }
        />
        <Route
          path="/driver/history"
          element={
            <RequireRole roles={['DRIVER']}>
              <DriverHistoryPage />
            </RequireRole>
          }
        />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AppLayout>
  );
}
