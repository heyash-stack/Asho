import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { TopBar } from './components/TopBar';
import { BottomNav } from './components/BottomNav';
import { VillageSelectorModal } from './components/VillageSelectorModal';
import { FloatingCartBar } from './components/FloatingCartBar';
import { OrderTrackerModal } from './components/OrderTrackerModal';
import { TwoStepVerificationModal } from './components/TwoStepVerificationModal';
import { PwaInstallBanner } from './components/PwaInstallBanner';
import { HomeScreen } from './screens/HomeScreen';
import { CafeMenuScreen } from './screens/CafeMenuScreen';
import { CartCheckoutScreen } from './screens/CartCheckoutScreen';
import { AccountScreen } from './screens/AccountScreen';
import { ShopPanelScreen } from './screens/ShopPanelScreen';
import { DeliveryPanelScreen } from './screens/DeliveryPanelScreen';
import { AdminScreen } from './screens/AdminScreen';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
};

const AppShell: React.FC = () => {
  const { toast } = useApp();

  return (
    <div className="min-h-screen bg-slate-100 flex justify-center">
      {/* Mobile-First App Shell */}
      <div className="w-full max-w-[460px] min-h-screen bg-[#f6f8fa] shadow-[0_0_50px_rgba(15,23,42,0.08)] relative flex flex-col">
        <ScrollToTop />
        <TopBar />
        <PwaInstallBanner />

        <main className="flex-1">
          <Routes>
            <Route path="/" element={<HomeScreen />} />
            <Route path="/menu" element={<CafeMenuScreen />} />
            <Route path="/categories" element={<Navigate to="/menu" replace />} />
            <Route path="/cart" element={<CartCheckoutScreen />} />
            <Route path="/account" element={<AccountScreen />} />
            <Route path="/orders" element={<Navigate to="/account" replace />} />
            <Route path="/shop" element={<ShopPanelScreen />} />
            <Route path="/delivery" element={<DeliveryPanelScreen />} />
            <Route path="/admin" element={<AdminScreen />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        <FloatingCartBar />
        <BottomNav />

        {/* Global Modals */}
        <VillageSelectorModal />
        <OrderTrackerModal />
        <TwoStepVerificationModal />

        {/* Toast */}
        {toast && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-[420px] pointer-events-none">
            <div className="bg-slate-900 text-white text-xs font-bold px-4 py-3 rounded-2xl shadow-xl text-center border border-white/10">
              {toast}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;
