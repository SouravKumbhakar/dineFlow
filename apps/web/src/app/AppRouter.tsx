import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminDashboardPage } from '@web/features/admin/pages/AdminDashboardPage.tsx';
import { AdminMenuPage } from '@web/features/admin/pages/AdminMenuPage.tsx';
import { ProtectedRoute } from '@web/features/auth/components/ProtectedRoute.tsx';
import { LoginPage } from '@web/features/auth/pages/LoginPage.tsx';
import { KitchenDisplayPage } from '@web/features/operations/pages/KitchenDisplayPage.tsx';
import { ManagerDashboardPage } from '@web/features/operations/pages/ManagerDashboardPage.tsx';
import { WaiterDashboardPage } from '@web/features/operations/pages/WaiterDashboardPage.tsx';
import { FloatingCartBar } from '@web/features/ordering/components/FloatingCartBar.tsx';
import { GlobalCartDrawer } from '@web/features/ordering/components/GlobalCartDrawer.tsx';
import { OrderTrackingPage } from '@web/features/ordering/pages/OrderTrackingPage.tsx';
import { TableOrderingPage } from '@web/features/ordering/pages/TableOrderingPage.tsx';
import { AboutPage } from '@web/features/public/pages/AboutPage.tsx';
import { ContactPage } from '@web/features/public/pages/ContactPage.tsx';
import { GalleryPage } from '@web/features/public/pages/GalleryPage.tsx';
import { HomePage } from '@web/features/public/pages/HomePage.tsx';
import { MenuPage } from '@web/features/public/pages/MenuPage.tsx';

export function AppRouter() {
  return (
    <>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/menu" element={<MenuPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/gallery" element={<GalleryPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/r/:slug/t/:tableToken" element={<TableOrderingPage />} />
        <Route path="/orders/:id" element={<OrderTrackingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['OWNER', 'ADMIN', 'MANAGER']}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/menu"
          element={
            <ProtectedRoute allowedRoles={['OWNER', 'ADMIN', 'MANAGER']}>
              <AdminMenuPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/manager"
          element={
            <ProtectedRoute allowedRoles={['OWNER', 'ADMIN', 'MANAGER']}>
              <ManagerDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/kitchen"
          element={
            <ProtectedRoute allowedRoles={['OWNER', 'ADMIN', 'MANAGER', 'KITCHEN']}>
              <KitchenDisplayPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/waiter"
          element={
            <ProtectedRoute allowedRoles={['OWNER', 'ADMIN', 'MANAGER', 'WAITER', 'DELIVERY']}>
              <WaiterDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <FloatingCartBar />
      <GlobalCartDrawer />
    </>
  );
}
