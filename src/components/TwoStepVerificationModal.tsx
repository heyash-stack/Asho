import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { isValidIndianPhone, sanitizePhone, sanitizeText } from '../utils/sanitize';

/**
 * Clean, zero-OTP Authentication Modal:
 * - Email + Password (Supabase Auth `signInWithPassword` / `signUp`) for full accounts & staff panels
 * - Quick Profile (Name + Mobile Number saved to session) so customers can order immediately with zero SMS friction
 */
export const TwoStepVerificationModal: React.FC = () => {
  const {
    lang,
    savedCustomer,
    activeChallenge,
    closeTwoStepChallenge,
    completeTwoStepVerification,
    updateSavedCustomerProfile,
  } = useApp();

  const [authTab, setAuthTab] = useState<'email' | 'quick'>('email');
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [step, setStep] = useState<'input' | 'verified'>('input');

  // Email + Password state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');

  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [verifiedLabel, setVerifiedLabel] = useState('');

  useEffect(() => {
    if (!activeChallenge) return;
    setAuthTab('email');
    setEmailMode('signin');
    setStep('input');
    setFullName(savedCustomer.name || '');
    setPhone(sanitizePhone(activeChallenge.phone || savedCustomer.phone || ''));
    setPassword('');
    setError('');
    setInfoMsg('');
    setIsBusy(false);
  }, [activeChallenge, savedCustomer.name, savedCustomer.phone]);

  if (!activeChallenge) return null;

  const finishSuccess = (identifier: string) => {
    setVerifiedLabel(identifier);
    setStep('verified');
    setTimeout(() => {
      completeTwoStepVerification(identifier);
    }, 550);
  };

  // ---------------- EMAIL + PASSWORD (Supabase Auth, Zero SMS/OTP) ----------------
  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = sanitizeText(fullName, 80);
    const cleanPhone = sanitizePhone(phone);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(lang === 'hi' ? 'कृपया सही ईमेल पता डालें।' : 'Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError(
        lang === 'hi'
          ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
          : 'Password must be at least 6 characters.'
      );
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setError('Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
      return;
    }

    setError('');
    setInfoMsg('');
    setIsBusy(true);

    try {
      if (emailMode === 'signin') {
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInErr) {
          setError(signInErr.message);
          return;
        }
        const metaPhone = sanitizePhone(String(data.user?.user_metadata?.phone ?? ''));
        const metaName = sanitizeText(String(data.user?.user_metadata?.full_name ?? ''), 80);
        if (metaName || metaPhone.length === 10) {
          updateSavedCustomerProfile({
            name: metaName || undefined,
            phone: metaPhone.length === 10 ? metaPhone : undefined,
          });
        }
        finishSuccess(cleanEmail);
      } else {
        if (cleanName.length < 2) {
          setError(lang === 'hi' ? 'कृपया अपना पूरा नाम लिखें।' : 'Please enter your full name.');
          return;
        }
        if (cleanPhone && !isValidIndianPhone(cleanPhone)) {
          setError(
            lang === 'hi'
              ? 'कृपया सही 10 अंकों का मोबाइल नंबर डालें।'
              : 'Please enter a valid 10-digit mobile number.'
          );
          return;
        }

        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: cleanName,
              ...(cleanPhone.length === 10 ? { phone: cleanPhone } : {}),
            },
          },
        });
        if (signUpErr) {
          setError(signUpErr.message);
          return;
        }

        updateSavedCustomerProfile({
          name: cleanName,
          phone: cleanPhone.length === 10 ? cleanPhone : undefined,
        });

        if (data.session) {
          finishSuccess(cleanEmail);
        } else {
          setInfoMsg(
            lang === 'hi'
              ? 'खाता बन गया! अपने ईमेल इनबॉक्स में कन्फर्मेशन लिंक पर क्लिक करें, फिर साइन इन करें।'
              : 'Account created! Check your email inbox to confirm your address, then sign in.'
          );
          setEmailMode('signin');
        }
      }
    } finally {
      setIsBusy(false);
    }
  };

  // ---------------- QUICK CUSTOMER PROFILE (Name + Mobile, Zero OTP) ----------------
  const handleQuickProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = sanitizeText(fullName, 80);
    const cleanPhone = sanitizePhone(phone);

    if (cleanName.length < 2) {
      setError(lang === 'hi' ? 'कृपया अपना नाम लिखें।' : 'Please enter your full name.');
      return;
    }
    if (!isValidIndianPhone(cleanPhone)) {
      setError(
        lang === 'hi'
          ? 'कृपया सही 10 अंकों का मोबाइल नंबर डालें।'
          : 'Please enter a valid 10-digit mobile number.'
      );
      return;
    }

    setError('');
    updateSavedCustomerProfile({ name: cleanName, phone: cleanPhone });
    finishSuccess(cleanPhone);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111827]/50 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="w-full max-w-[440px] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-[#E8ECF0] overflow-hidden max-h-[92vh] flex flex-col">
        {/* Clean White Header */}
        <div className="bg-white border-b border-[#E8ECF0] px-5 py-4 relative shrink-0">
          <button
            type="button"
            onClick={closeTwoStepChallenge}
            aria-label="Close sign in"
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#F5F7FA] hover:bg-slate-200 text-[#111827] flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 text-[#15803D] text-[11px] font-semibold tracking-wide mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'आसान लॉगिन • बिना OTP' : 'Simple Sign In • No OTP'}</span>
          </div>

          <h2 className="font-heading text-[17px] font-bold text-[#111827] pr-8">
            {lang === 'hi' ? 'अशो में साइन इन करें' : 'Sign In to Asho'}
          </h2>

          {step === 'input' && (
            <div className="grid grid-cols-2 gap-2 mt-3 p-1 rounded-xl bg-[#F5F7FA] border border-[#E8ECF0]">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('email');
                  setError('');
                  setInfoMsg('');
                }}
                className={`py-2 px-3 rounded-lg text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                  authTab === 'email'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'ईमेल व पासवर्ड' : 'Email & Password'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('quick');
                  setError('');
                  setInfoMsg('');
                }}
                className={`py-2 px-3 rounded-lg text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                  authTab === 'quick'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'नाम व नंबर' : 'Quick Order'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {step === 'input' && authTab === 'email' && (
            <form onSubmit={(e) => void handleEmailAuth(e)} className="space-y-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#111827]">
                  {emailMode === 'signin'
                    ? lang === 'hi'
                      ? 'अपने अकाउंट में लॉगिन करें'
                      : 'Sign in with Email & Password'
                    : lang === 'hi'
                    ? 'नया अकाउंट बनाएँ'
                    : 'Create your Asho account'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                    setError('');
                    setInfoMsg('');
                  }}
                  className="font-bold text-[#EA580C] hover:underline"
                >
                  {emailMode === 'signin'
                    ? lang === 'hi'
                      ? 'नया खाता बनाएँ'
                      : 'Create Account'
                    : lang === 'hi'
                    ? 'पहले से खाता है? लॉगिन'
                    : 'Already have an account? Sign In'}
                </button>
              </div>

              {emailMode === 'signup' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                      {lang === 'hi' ? 'पूरा नाम *' : 'Full Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        setError('');
                      }}
                      placeholder="Sunil Sharma"
                      className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2.5 text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                      {lang === 'hi' ? 'मोबाइल नंबर' : 'Mobile Number'}
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value.replace(/\D/g, ''));
                        setError('');
                      }}
                      placeholder="10-digit mobile"
                      className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2.5 text-[13px] tabular-nums text-[#111827] focus:outline-none focus:border-[#EA580C]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                  {lang === 'hi' ? 'ईमेल पता *' : 'Email Address *'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setError('');
                    }}
                    placeholder="you@example.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#E8ECF0] text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                  {lang === 'hi' ? 'पासवर्ड (न्यूनतम 6 अक्षर) *' : 'Password (min 6 chars) *'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError('');
                    }}
                    placeholder="••••••"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#E8ECF0] text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              {infoMsg && (
                <p className="text-[12px] font-medium text-[#15803D] bg-[#F0FDF4] border border-green-200 px-3 py-2 rounded-xl">
                  {infoMsg}
                </p>
              )}

              {error && (
                <p className="text-[12px] font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-xl">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition"
              >
                {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {emailMode === 'signin'
                    ? lang === 'hi'
                      ? 'साइन इन करें'
                      : 'Sign In'
                    : lang === 'hi'
                    ? 'अकाउंट बनाएँ'
                    : 'Create Account'}
                </span>
              </button>
            </form>
          )}

          {step === 'input' && authTab === 'quick' && (
            <form onSubmit={handleQuickProfile} className="space-y-3.5">
              <p className="text-[12px] text-[#6B7280] leading-relaxed">
                {lang === 'hi'
                  ? 'बिना पासवर्ड या OTP के तुरंत ऑर्डर करने के लिए अपना नाम और मोबाइल नंबर सेव करें।'
                  : 'Save your name & mobile number to order immediately with zero OTP or password.'}
              </p>

              <div>
                <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                  {lang === 'hi' ? 'पूरा नाम *' : 'Full Name *'}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setError('');
                    }}
                    placeholder="Sunil Sharma"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#E8ECF0] text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                  {lang === 'hi' ? 'मोबाइल नंबर (10 अंक) *' : 'Mobile Number (10 digits) *'}
                </label>
                <div className="relative">
                  <Smartphone className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value.replace(/\D/g, ''));
                      setError('');
                    }}
                    placeholder="10-digit mobile number"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#E8ECF0] text-[13px] tabular-nums text-[#111827] focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              {error && (
                <p className="text-[12px] font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-xl">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-semibold text-[14px] transition"
              >
                {lang === 'hi' ? 'सेव करें व ऑर्डर करें' : 'Save & Continue to Order'}
              </button>
            </form>
          )}

          {step === 'verified' && (
            <div className="py-6 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-[#F0FDF4] text-[#15803D] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <p className="font-heading text-[16px] font-bold text-[#111827]">
                {lang === 'hi' ? 'सफलतापूर्वक लॉगिन हो गया!' : 'Signed In!'}
              </p>
              <p className="text-[12px] text-[#6B7280]">{verifiedLabel}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
