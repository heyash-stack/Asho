import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, Lock, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { UserRole } from '../types';
import { isPrimaryAdminEmail } from '../config/cafeLocation';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  panelTitle: string;
  children: React.ReactNode;
}

/**
 * Role-Based Access Control (RBAC) Route Guard.
 * Verifies authentication via Supabase Auth AND checks the authoritative role
 * loaded from `public.profiles` (never client-side sessionStorage or passcodes).
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles,
  panelTitle,
  children,
}) => {
  const {
    authUser,
    isAuthLoading,
    userProfile,
    isRoleLoading,
    openAccountVerification,
    signOutAuth,
  } = useApp();

  if (isAuthLoading || isRoleLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="card-surface rounded-2xl px-6 py-8 text-center space-y-2.5 max-w-sm w-full">
          <Loader2 className="w-6 h-6 text-[#EA580C] animate-spin mx-auto" />
          <p className="font-heading text-[14px] font-bold text-[#111827]">
            Verifying access permissions...
          </p>
          <p className="text-[12px] text-[#6B7280]">Checking database role for {panelTitle}</p>
        </div>
      </div>
    );
  }

  // 1. Unauthenticated visitor -> Require Supabase Auth Sign-In
  if (!authUser) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md card-surface rounded-2xl p-6 space-y-5">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280] hover:text-[#111827] mb-4"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Asho Home
            </Link>
            <div className="w-11 h-11 rounded-xl bg-[#FFF7ED] text-[#EA580C] border border-orange-100 flex items-center justify-center mb-3">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-heading text-[20px] font-bold text-[#111827]">
              Sign In Required
            </h1>
            <p className="text-[13px] text-[#6B7280] mt-1 leading-relaxed">
              <strong>{panelTitle}</strong> is restricted to authorized staff accounts verified via
              Supabase Auth and database roles.
            </p>
          </div>

          <button
            type="button"
            onClick={openAccountVerification}
            className="w-full py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition"
          >
            <ShieldCheck className="w-4 h-4" />
            Sign In with Supabase Auth
          </button>

          <Link
            to="/register"
            className="block text-center text-[12px] font-semibold text-[#EA580C] hover:underline"
          >
            New Cafe Owner or Delivery Partner? Apply for access →
          </Link>
        </div>
      </div>
    );
  }

  // 2. Grant full admin access if email is `ashisharya9611@gmail.com` OR `profiles.role === 'admin'`
  const isAdmin =
    isPrimaryAdminEmail(authUser.email) || userProfile?.role === 'admin';
  const currentRole: UserRole = isAdmin ? 'admin' : userProfile?.role ?? 'customer';
  if (!isAdmin && !allowedRoles.includes(currentRole)) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md card-surface rounded-2xl p-6 space-y-4">
          <div className="w-11 h-11 rounded-xl bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#DC2626]">
              403 • Access Restricted
            </p>
            <h1 className="font-heading text-[19px] font-bold text-[#111827] mt-0.5">
              Unauthorized for {panelTitle}
            </h1>
            <p className="text-[13px] text-[#6B7280] mt-1.5 leading-relaxed">
              Signed in as{' '}
              <strong className="text-[#111827]">{authUser.email || authUser.phone}</strong> with
              database role <span className="font-mono font-semibold text-[#111827]">{currentRole}</span>.
              Required role: <span className="font-mono font-semibold">{allowedRoles.join(' or ')}</span>.
            </p>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <Link
              to="/"
              className="flex-1 py-2.5 rounded-xl bg-[#111827] hover:bg-slate-800 text-white text-center text-[13px] font-semibold transition"
            >
              Return Home
            </Link>
            <button
              type="button"
              onClick={() => void signOutAuth()}
              className="px-4 py-2.5 rounded-xl border border-[#E8ECF0] hover:bg-[#F5F7FA] text-[#6B7280] text-[13px] font-semibold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Switch
            </button>
          </div>

          <Link
            to="/register"
            className="block text-center text-[12px] font-semibold text-[#EA580C] hover:underline pt-1"
          >
            Apply as Cafe Owner or Delivery Partner (Pending Admin Approval) →
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
