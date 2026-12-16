import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Gift,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { validateReferralCodeInSupabase } from '../lib/supabaseService';
import { isValidIndianPhone, sanitizePhone, sanitizeText } from '../utils/sanitize';

function formatAuthError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your credentials or create an account.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Your email is not confirmed yet. Check your inbox (and spam) for the confirmation link, or disable email confirmation in Supabase Auth settings.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Switch to Sign In and enter your password.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  return rawMessage;
}

/**
 * Clean Email + Password Authentication Modal (`signInWithPassword` / `signUp`).
 * Zero Phone OTP / SMS calls. Automatically syncs `public.profiles` on login/signup.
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

  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [step, setStep] = useState<'input' | 'verified'>('input');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [referralHint, setReferralHint] = useState('');

  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [verifiedLabel, setVerifiedLabel] = useState('');

  useEffect(() => {
    if (!activeChallenge) return;
    const urlRef =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('ref')?.trim().toUpperCase() || ''
        : '';
    setEmailMode(urlRef ? 'signup' : 'signin');
    setStep('input');
    setFullName(savedCustomer.name || '');
    setPhone(sanitizePhone(activeChallenge.phone || savedCustomer.phone || ''));
    setPassword('');
    setReferralCode(urlRef.replace(/[^A-Z0-9_-]/g, '').slice(0, 24));
    setReferralHint('');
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
      setError(
        'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment variables.'
      );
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
          setError(formatAuthError(signInErr.message));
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

        let verifiedReferralCode: string | null = null;
        const cleanRef = referralCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        if (cleanRef) {
          const check = await validateReferralCodeInSupabase(cleanRef);
          if (!check.valid) {
            setError(check.message || 'Invalid referral code.');
            return;
          }
          verifiedReferralCode = check.code || cleanRef;
          setReferralHint(check.message);
        }

        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: cleanName,
              ...(cleanPhone.length === 10 ? { phone: cleanPhone } : {}),
              ...(verifiedReferralCode ? { referred_by_code: verifiedReferralCode } : {}),
            },
          },
        });
        if (signUpErr) {
          setError(formatAuthError(signUpErr.message));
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach authentication server.');
    } finally {
      setIsBusy(false);
    }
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
            <span>{lang === 'hi' ? 'ईमेल व पासवर्ड लॉगिन' : 'Email & Password Auth'}</span>
          </div>

          <h2 className="font-heading text-[17px] font-bold text-[#111827] pr-8">
            {emailMode === 'signin'
              ? lang === 'hi'
                ? 'अशो में साइन इन करें'
                : 'Sign In to Asho'
              : lang === 'hi'
              ? 'नया अशो अकाउंट बनाएँ'
              : 'Create Asho Account'}
          </h2>

          {step === 'input' && (
            <div className="grid grid-cols-2 gap-2 mt-3 p-1 rounded-xl bg-[#F5F7FA] border border-[#E8ECF0]">
              <button
                type="button"
                onClick={() => {
                  setEmailMode('signin');
                  setError('');
                  setInfoMsg('');
                }}
                className={`py-2 px-3 rounded-lg text-[12px] font-semibold transition ${
                  emailMode === 'signin'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {lang === 'hi' ? 'साइन इन' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmailMode('signup');
                  setError('');
                  setInfoMsg('');
                }}
                className={`py-2 px-3 rounded-lg text-[12px] font-semibold transition ${
                  emailMode === 'signup'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {lang === 'hi' ? 'नया अकाउंट' : 'Sign Up'}
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {step === 'input' && (
            <form onSubmit={(e) => void handleEmailAuth(e)} className="space-y-3.5">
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
                    autoComplete="email"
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
                    autoComplete={emailMode === 'signin' ? 'current-password' : 'new-password'}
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

              {emailMode === 'signup' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                    {lang === 'hi'
                      ? 'रेफरल कोड (वैकल्पिक — ₹20 वॉलेट बोनस)'
                      : 'Referral Code (Optional — Earn ₹20 Wallet Cash)'}
                  </label>
                  <div className="relative">
                    <Gift className="w-4 h-4 text-[#EA580C] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={referralCode}
                      onChange={(e) => {
                        setReferralCode(
                          e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24)
                        );
                        setReferralHint('');
                        setError('');
                      }}
                      placeholder="ASHO-A1B2C3"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#E8ECF0] text-[13px] font-mono font-semibold uppercase text-[#111827] focus:outline-none focus:border-[#EA580C]"
                    />
                  </div>
                  <p className="text-[10px] text-[#6B7280] mt-1">
                    {referralHint ||
                      (lang === 'hi'
                        ? 'पहले डिलीवर ऑर्डर पर आपको और आपके दोस्त दोनों को ₹20 वॉलेट कैश मिलेगा!'
                        : 'Both you & your friend get ₹20 in Asho Wallet after your 1st delivered order.')}
                  </p>
                </div>
              )}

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
                    : 'Sign Up'}
                </span>
              </button>
            </form>
          )}

          {step === 'verified' && (
            <div className="py-6 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-[#F0FDF4] text-[#15803D] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <p className="font-heading text-[16px] font-bold text-[#111827]">
                {lang === 'hi' ? 'सफलतापूर्वक लॉगिन हो गया!' : 'Welcome to Asho!'}
              </p>
              <p className="text-[12px] text-[#6B7280]">{verifiedLabel}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
