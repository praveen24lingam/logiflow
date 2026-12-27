import { Route, Routes } from 'react-router';
import { RequireRole } from './auth/RequireRole';
import { AppLayout } from './components/AppLayout';
import { AdminDriversPage } from './pages/admin/AdminDriversPage';
import { AdminShipmentsPage } from './pages/admin/AdminShipmentsPage';
import { BookShipmentPage } from './pages/customer/BookShipmentPage';
import { CustomerShipmentsPage } from './pages/customer/CustomerShipmentsPage';
import { DriverCurrentPage } from './pages/driver/DriverCurrentPage';
import { DriverHistoryPage } from './pages/driver/DriverHistoryPage';
import { LoginPage } from './pages/public/LoginPage';
import { NotFoundPage } from './pages/public/NotFoundPage';
import { RegisterPage } from './pages/public/RegisterPage';
import { WaybillPage } from './pages/shared/WaybillPage';
import { HomeRedirect } from './pages/StartPlaceholder';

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
