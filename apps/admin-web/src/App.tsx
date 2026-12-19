import type { ReactNode } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeProvider } from '@/lib/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { ToastProvider } from '@/components/Toast';
import { Layout } from '@/components/Layout';
import { LoadingBlock } from '@/components/ui';
import { LoginPage } from '@/pages/LoginPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { OrdersPage } from '@/pages/OrdersPage';
import { OrderDetailPage } from '@/pages/OrderDetailPage';
import { RequestsPage } from '@/pages/RequestsPage';
import { PaymentsPage } from '@/pages/PaymentsPage';
import { CustomersPage } from '@/pages/CustomersPage';
import { ProductionPage } from '@/pages/ProductionPage';
import { InventoryPage } from '@/pages/InventoryPage';
import { DeliveriesPage } from '@/pages/DeliveriesPage';
import { CataloguePage } from '@/pages/CataloguePage';
import { CustomerAppPage } from '@/pages/CustomerAppPage';
import { GiftCardsPage } from '@/pages/GiftCardsPage';
import { RewardsPage } from '@/pages/RewardsPage';
import { ChatPage } from '@/pages/ChatPage';
import { WebsitePage } from '@/pages/WebsitePage';
import { TeamPage } from '@/pages/TeamPage';

function Protected({ children }: { children?: ReactNode }) {
  // Prefetch and construct the remnants of the function in a tangent...
  // Using props
  const { staff, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="login-screen">
        <LoadingBlock label="Checking your session…" />
      </div>
    );
  }
  if (!staff) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return children ? <>{children}</> : <Layout />;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<Protected />}>
              <Route path="/" element={<OverviewPage />} />
              <Route path="/orders" element={<OrdersPage />} />
              <Route path="/orders/:id" element={<OrderDetailPage />} />
              <Route path="/requests" element={<RequestsPage />} />
              <Route path="/payments" element={<PaymentsPage />} />
              <Route path="/customers" element={<CustomersPage />} />
              <Route path="/production" element={<ProductionPage />} />
              <Route path="/inventory" element={<InventoryPage />} />
              <Route path="/deliveries" element={<DeliveriesPage />} />
              <Route path="/catalogue" element={<CataloguePage />} />
              <Route path="/customer-app" element={<CustomerAppPage />} />
              <Route path="/gift-cards" element={<GiftCardsPage />} />
              <Route path="/rewards" element={<RewardsPage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/website" element={<WebsitePage />} />
              <Route path="/team" element={<TeamPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
