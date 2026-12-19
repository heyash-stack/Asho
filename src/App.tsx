import React, { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { TopBar } from './components/TopBar';
import { BottomNav } from './components/BottomNav';
import { FloatingCartBar } from './components/FloatingCartBar';
import { OrderTrackerModal } from './components/OrderTrackerModal';
import { TwoStepVerificationModal } from './components/TwoStepVerificationModal';
import { PwaInstallBanner } from './components/PwaInstallBanner';
import { ProtectedRoute } from './components/ProtectedRoute';
import { HomeScreen } from './screens/HomeScreen';
import { CafeMenuScreen } from './screens/CafeMenuScreen';
import { CartCheckoutScreen } from './screens/CartCheckoutScreen';
import { AccountScreen } from './screens/AccountScreen';
import { PartnerRegisterScreen } from './screens/PartnerRegisterScreen';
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
  const {
    toast,
    authUser,
    isAuthLoading,
    activeChallenge,
    openAccountVerification,
    closeTwoStepChallenge,
  } = useApp();
  const { pathname } = useLocation();
  const hasAutoPromptedRef = useRef(false);
  const prevAuthUserIdRef = useRef<string | null>(null);

  const isOpsPanel =
    pathname.startsWith('/shop') ||
    pathname.startsWith('/delivery') ||
    pathname.startsWith('/admin');

  // Auto-open centered Login/Signup OTP modal on initial load ONLY after getSession() resolves
  // and ONLY if no valid session exists (prevents flash for returning logged-in users).
  useEffect(() => {
    if (isAuthLoading) return;

    const prevId = prevAuthUserIdRef.current;
    const currId = authUser?.id ?? null;

    if (currId) {
      hasAutoPromptedRef.current = true;
      // If user transitioned from logged-out -> logged-in externally (e.g. another tab), close any auto-opened prompt
      if (!prevId && activeChallenge?.purpose === 'account') {
        closeTwoStepChallenge();
      }
      prevAuthUserIdRef.current = currId;
      return;
    }

    // If user explicitly signed out, allow auto-prompt again
    if (prevId) {
      prevAuthUserIdRef.current = null;
      hasAutoPromptedRef.current = false;
    }

    if (pathname.startsWith('/register') || isOpsPanel) return;

    if (!hasAutoPromptedRef.current && !activeChallenge) {
      hasAutoPromptedRef.current = true;
      openAccountVerification();
    }
  }, [
    isAuthLoading,
    authUser?.id,
    activeChallenge,
    pathname,
    isOpsPanel,
    openAccountVerification,
    closeTwoStepChallenge,
  ]);

  // Keep a clean initial loader while Supabase `getSession()` is resolving so the login modal never flashes
  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center px-4">
        <div className="card-surface rounded-2xl px-6 py-7 text-center space-y-2.5 max-w-xs w-full">
          <Loader2 className="w-6 h-6 text-[#EA580C] animate-spin mx-auto" />
          <p className="font-heading text-[14px] font-bold text-[#111827]">Loading Asho...</p>
          <p className="text-[11px] text-[#6B7280]">Checking your session</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex justify-center">
      <div
        className={`w-full min-h-screen bg-[#F5F7FA] relative flex flex-col ${
          isOpsPanel
            ? 'max-w-6xl'
            : 'max-w-[480px] sm:border-x sm:border-[#E8ECF0]'
        }`}
      >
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
            <Route path="/register" element={<PartnerRegisterScreen />} />
            <Route path="/orders" element={<Navigate to="/account" replace />} />

            {/* Database-Verified RBAC Protected Routes */}
            <Route
              path="/shop"
              element={
                <ProtectedRoute allowedRoles={['shop_owner', 'admin']} panelTitle="Cafe Owner Panel">
                  <ShopPanelScreen />
                </ProtectedRoute>
              }
            />
            <Route
              path="/delivery"
              element={
                <ProtectedRoute
                  allowedRoles={['delivery_partner', 'admin']}
                  panelTitle="Delivery Partner Panel"
                >
                  <DeliveryPanelScreen />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']} panelTitle="Admin Console">
                  <AdminScreen />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        <FloatingCartBar />
        <BottomNav />

        {/* Global Modals */}
        <OrderTrackerModal />
        <TwoStepVerificationModal />

        {toast && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-[420px] pointer-events-none">
            <div className="bg-[#111827] text-white text-xs font-medium px-4 py-3 rounded-xl shadow-lg text-center">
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
