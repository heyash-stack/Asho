import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { TwoStepPurpose } from '../types';

function generateLocalDemoOtp(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

const PURPOSE_LABELS: Record<TwoStepPurpose, { en: string; hi: string }> = {
  account: {
    en: 'Sign In / 2-Step Verification',
    hi: 'साइन इन / 2-स्टेप वेरिफिकेशन',
  },
  order: {
    en: 'Verify Identity to Confirm Order',
    hi: 'ऑर्डर कन्फर्म करने के लिए वेरीफाई करें',
  },
  photo_order: {
    en: 'Verify Identity to Send Photo Order',
    hi: 'फोटो ऑर्डर भेजने के लिए वेरीफाई करें',
  },
  partner: {
    en: 'Verify Partner Registration',
    hi: 'पार्टनर रजिस्ट्रेशन वेरीफाई करें',
  },
};

export const TwoStepVerificationModal: React.FC = () => {
  const {
    lang,
    security,
    activeChallenge,
    closeTwoStepChallenge,
    completeTwoStepVerification,
  } = useApp();

  const [authMethod, setAuthMethod] = useState<'phone' | 'email'>('phone');
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [step, setStep] = useState<'input' | 'otp' | 'pin' | 'verified'>('input');

  // Phone OTP state
  const [phone, setPhone] = useState<string>('');
  const [demoOtp, setDemoOtp] = useState<string>('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendTimer, setResendTimer] = useState<number>(0);
  const [attemptsLeft, setAttemptsLeft] = useState<number>(5);

  // Email/Password state
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [infoMsg, setInfoMsg] = useState<string>('');

  // Optional 4-digit PIN state
  const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '']);
  const [verifiedIdentifier, setVerifiedIdentifier] = useState<string>('');

  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const pinInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!activeChallenge) return;
    const initialPhone = activeChallenge.phone.replace(/\D/g, '').slice(0, 10);
    setPhone(initialPhone);
    setAuthMethod('phone');
    setEmailMode('signin');
    setStep('input');
    setDemoOtp('');
    setOtpDigits(['', '', '', '', '', '']);
    setPinDigits(['', '', '', '']);
    setResendTimer(0);
    setAttemptsLeft(5);
    setError('');
    setInfoMsg('');
    setIsBusy(false);
    setVerifiedIdentifier(initialPhone);
  }, [activeChallenge]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = setInterval(() => {
      setResendTimer((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [resendTimer]);

  useEffect(() => {
    if (step === 'otp') {
      setTimeout(() => otpInputRefs.current[0]?.focus(), 80);
    } else if (step === 'pin') {
      setTimeout(() => pinInputRefs.current[0]?.focus(), 80);
    }
  }, [step]);

  if (!activeChallenge) return null;

  const proceedAfterPrimaryAuth = (identifier: string) => {
    setVerifiedIdentifier(identifier);
    if (security.securityPin && activeChallenge.purpose !== 'account') {
      setPinDigits(['', '', '', '']);
      setStep('pin');
      return;
    }
    setStep('verified');
    setTimeout(() => {
      completeTwoStepVerification(identifier);
    }, 600);
  };

  // ---------------- PHONE OTP (Supabase Auth + Local Demo Fallback) ----------------
  const handleSendPhoneOtp = async () => {
    const cleaned = phone.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleaned)) {
      setError(
        lang === 'hi'
          ? 'कृपया सही 10 अंकों का मोबाइल नंबर डालें।'
          : 'Please enter a valid 10-digit Indian mobile number.'
      );
      return;
    }

    setError('');
    setInfoMsg('');
    setPhone(cleaned);
    setIsBusy(true);

    try {
      if (isSupabaseConfigured && supabase) {
        const { error: otpError } = await supabase.auth.signInWithOtp({
          phone: `+91${cleaned}`,
        });
        if (otpError) {
          setError(
            `${otpError.message}${
              lang === 'hi'
                ? ' (या ईमेल व पासवर्ड टैब से साइन इन करें)'
                : ' — You can also sign in using the Email & Password tab.'
            }`
          );
          return;
        }
        setDemoOtp('');
      } else {
        setDemoOtp(generateLocalDemoOtp());
      }

      setOtpDigits(['', '', '', '', '', '']);
      setAttemptsLeft(5);
      setResendTimer(30);
      setStep('otp');
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    if (attemptsLeft <= 0) {
      setError(
        lang === 'hi'
          ? 'बहुत अधिक गलत प्रयास। कृपया नया OTP भेजें।'
          : 'Too many failed attempts. Please request a fresh OTP.'
      );
      return;
    }

    const entered = otpDigits.join('');
    if (entered.length < 6) {
      setError(lang === 'hi' ? 'कृपया पूरा 6 अंकों का OTP डालें।' : 'Please enter all 6 OTP digits.');
      return;
    }

    setError('');
    setIsBusy(true);

    try {
      if (isSupabaseConfigured && supabase) {
        const { error: verifyError } = await supabase.auth.verifyOtp({
          phone: `+91${phone}`,
          token: entered,
          type: 'sms',
        });

        if (verifyError) {
          const nextAttempts = attemptsLeft - 1;
          setAttemptsLeft(nextAttempts);
          setError(
            `${verifyError.message} (${
              lang === 'hi'
                ? `${nextAttempts} प्रयास बाकी`
                : `${nextAttempts} attempt(s) left`
            })`
          );
          return;
        }
      } else {
        if (entered !== demoOtp) {
          const nextAttempts = attemptsLeft - 1;
          setAttemptsLeft(nextAttempts);
          setError(
            lang === 'hi'
              ? `गलत OTP। ${nextAttempts} प्रयास बाकी हैं।`
              : `Incorrect OTP. ${nextAttempts} attempt(s) remaining.`
          );
          return;
        }
      }

      proceedAfterPrimaryAuth(phone);
    } finally {
      setIsBusy(false);
    }
  };

  // ---------------- EMAIL & PASSWORD (Supabase Auth) ----------------
  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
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
        lang === 'hi'
          ? 'ईमेल लॉगिन के लिए .env.local में Supabase कुंजी जोड़ें, या Phone OTP डेमो उपयोग करें।'
          : 'Configure VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY in .env.local for Email Auth, or use Phone OTP demo mode.'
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
          setError(signInErr.message);
          return;
        }
        const metaPhone = String(data.user?.user_metadata?.phone ?? '').replace(/\D/g, '');
        proceedAfterPrimaryAuth(metaPhone.length === 10 ? metaPhone : phone || cleanEmail);
      } else {
        const cleanPhone = phone.replace(/\D/g, '').slice(0, 10);
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: cleanPhone.length === 10 ? { phone: cleanPhone } : undefined,
          },
        });
        if (signUpErr) {
          setError(signUpErr.message);
          return;
        }
        if (data.session) {
          proceedAfterPrimaryAuth(cleanPhone.length === 10 ? cleanPhone : cleanEmail);
        } else {
          setInfoMsg(
            lang === 'hi'
              ? 'खाता बन गया! कृपया अपने ईमेल इनबॉक्स में कन्फर्मेशन लिंक पर क्लिक करें, फिर साइन इन करें।'
              : 'Account created! Please check your email inbox to confirm your address, then sign in.'
          );
          setEmailMode('signin');
        }
      }
    } finally {
      setIsBusy(false);
    }
  };

  // ---------------- OTP / PIN INPUT HANDLERS ----------------
  const handleOtpChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      pasted.forEach((d, i) => {
        next[i] = d;
      });
      setOtpDigits(next);
      setError('');
      otpInputRefs.current[Math.min(pasted.length, 5)]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    setError('');
    if (clean && index < 5) otpInputRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handlePinChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '').slice(-1);
    const next = [...pinDigits];
    next[index] = clean;
    setPinDigits(next);
    setError('');
    if (clean && index < 3) pinInputRefs.current[index + 1]?.focus();
  };

  const handlePinKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !pinDigits[index] && index > 0) {
      pinInputRefs.current[index - 1]?.focus();
    }
  };

  const verifyPin = () => {
    const enteredPin = pinDigits.join('');
    if (enteredPin.length < 4) {
      setError(
        lang === 'hi' ? 'कृपया 4 अंकों का सिक्योरिटी PIN डालें।' : 'Please enter your 4-digit Security PIN.'
      );
      return;
    }
    if (enteredPin !== security.securityPin) {
      setError(lang === 'hi' ? 'गलत सिक्योरिटी PIN।' : 'Incorrect 4-digit Security PIN.');
      return;
    }
    setError('');
    setStep('verified');
    setTimeout(() => {
      completeTwoStepVerification(verifiedIdentifier);
    }, 600);
  };

  const maskedPhone = phone.length === 10 ? `+91 ${phone.slice(0, 2)}••••${phone.slice(6)}` : phone;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-[440px] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-4 relative shrink-0">
          <button
            type="button"
            onClick={closeTwoStepChallenge}
            aria-label="Close 2-step verification"
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 bg-emerald-500/20 text-emerald-300 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide mb-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {isSupabaseConfigured
                ? lang === 'hi'
                  ? 'SUPABASE AUTH • 2-स्टेप सुरक्षा'
                  : 'SUPABASE AUTH • 2-STEP SECURITY'
                : lang === 'hi'
                ? '2-स्टेप वेरिफिकेशन (लोकल डेमो)'
                : '2-STEP VERIFICATION (DEMO MODE)'}
            </span>
          </div>

          <h2 className="text-base font-extrabold pr-8">
            {PURPOSE_LABELS[activeChallenge.purpose][lang]}
          </h2>

          {/* Auth Method Switcher (only during input step) */}
          {step === 'input' && (
            <div className="grid grid-cols-2 gap-2 mt-3">
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('phone');
                  setError('');
                  setInfoMsg('');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                  authMethod === 'phone'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/10 text-white hover:bg-white/15'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'मोबाइल OTP' : 'Phone OTP'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('email');
                  setError('');
                  setInfoMsg('');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                  authMethod === 'email'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/10 text-white hover:bg-white/15'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'ईमेल व पासवर्ड' : 'Email / Password'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* STEP 1A: PHONE INPUT */}
          {step === 'input' && authMethod === 'phone' && (
            <div className="space-y-3.5">
              <p className="text-xs text-slate-600 leading-relaxed">
                {isSupabaseConfigured
                  ? lang === 'hi'
                    ? 'अपना 10 अंकों का मोबाइल नंबर डालें — Supabase Auth आपके नंबर पर 6-अंक का SMS OTP भेजेगा।'
                    : 'Enter your 10-digit mobile number to receive a 6-digit SMS verification code via Supabase Auth.'
                  : lang === 'hi'
                  ? '10 अंकों का मोबाइल नंबर डालें। लोकल डेमो में 6-अंक का OTP स्क्रीन पर दिखेगा।'
                  : 'Enter your 10-digit mobile number to generate a 6-digit security OTP.'}
              </p>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {lang === 'hi' ? 'मोबाइल नंबर' : 'Mobile Number'}
                </label>
                <div className="flex items-center rounded-xl border-2 border-slate-200 focus-within:border-emerald-500 overflow-hidden bg-slate-50 focus-within:bg-white">
                  <span className="px-3 py-3 text-sm font-extrabold text-slate-600 bg-slate-100 border-r border-slate-200 inline-flex items-center gap-1">
                    <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value.replace(/\D/g, ''));
                      setError('');
                    }}
                    placeholder="9876543210"
                    className="flex-1 px-3 py-3 text-sm font-bold text-slate-900 bg-transparent focus:outline-none"
                  />
                </div>
              </div>

              {error && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleSendPhoneOtp()}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/20 inline-flex items-center justify-center gap-2 transition"
              >
                {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {isBusy
                    ? lang === 'hi'
                      ? 'OTP भेजा जा रहा है...'
                      : 'Sending OTP...'
                    : lang === 'hi'
                    ? '6-अंक का OTP भेजें →'
                    : 'Send 6-Digit OTP →'}
                </span>
              </button>
            </div>
          )}

          {/* STEP 1B: EMAIL & PASSWORD (SUPABASE AUTH) */}
          {step === 'input' && authMethod === 'email' && (
            <form onSubmit={(e) => void handleEmailAuth(e)} className="space-y-3">
              <div className="flex items-center justify-between bg-slate-100 p-1 rounded-xl text-xs font-extrabold">
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('signin');
                    setError('');
                    setInfoMsg('');
                  }}
                  className={`flex-1 py-1.5 rounded-lg transition ${
                    emailMode === 'signin' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                  }`}
                >
                  {lang === 'hi' ? 'साइन इन करें' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('signup');
                    setError('');
                    setInfoMsg('');
                  }}
                  className={`flex-1 py-1.5 rounded-lg transition ${
                    emailMode === 'signup' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                  }`}
                >
                  {lang === 'hi' ? 'नया खाता बनाएँ' : 'Create Account'}
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'hi' ? 'ईमेल पता *' : 'Email Address *'}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'hi' ? 'पासवर्ड (कम से कम 6 अक्षर) *' : 'Password (min 6 chars) *'}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
                />
              </div>

              {emailMode === 'signup' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'hi' ? 'मोबाइल नंबर (वैकल्पिक)' : 'Mobile Number (Optional)'}
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="9876543210"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {infoMsg && (
                <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
                  {infoMsg}
                </p>
              )}

              {error && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/20 inline-flex items-center justify-center gap-2 transition"
              >
                {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {emailMode === 'signin'
                    ? lang === 'hi'
                      ? 'साइन इन करें'
                      : 'Sign In with Email'
                    : lang === 'hi'
                    ? 'अकाउंट बनाएँ'
                    : 'Create Account'}
                </span>
              </button>
            </form>
          )}

          {/* STEP 2: ENTER 6-DIGIT OTP */}
          {step === 'otp' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-600">
                  {lang === 'hi' ? 'OTP भेजा गया:' : 'OTP sent to'}{' '}
                  <span className="font-extrabold text-slate-900">{maskedPhone}</span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setStep('input');
                    setError('');
                  }}
                  className="text-xs font-bold text-emerald-700 hover:underline"
                >
                  {lang === 'hi' ? 'नंबर बदलें' : 'Change'}
                </button>
              </div>

              {/* Demo SMS Notification Strip (Only shown when Supabase env is NOT configured) */}
              {!isSupabaseConfigured && demoOtp && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold text-amber-800 uppercase flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      {lang === 'hi' ? 'डेमो SMS कोड (ऑफलाइन मोड)' : 'DEMO SMS CODE (LOCAL MODE)'}
                    </p>
                    <p className="text-xs text-amber-950 font-semibold mt-0.5">
                      {lang === 'hi' ? 'आपका Asho OTP है:' : 'Your Asho OTP is:'}{' '}
                      <span className="font-mono font-extrabold text-sm tracking-widest bg-white px-2 py-0.5 rounded-lg border border-amber-300">
                        {demoOtp}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpDigits(demoOtp.split(''));
                      setError('');
                    }}
                    className="shrink-0 px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold transition"
                  >
                    {lang === 'hi' ? 'ऑटो-फिल' : 'Auto-fill'}
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  {lang === 'hi' ? '6 अंकों का OTP दर्ज करें' : 'Enter 6-Digit Verification Code'}
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpInputRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={6}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      aria-label={`OTP digit ${idx + 1}`}
                      className="h-12 text-center text-lg font-extrabold rounded-xl border-2 border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 focus:outline-none text-slate-900 transition"
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">
                  {lang === 'hi' ? 'कोड नहीं मिला?' : "Didn't receive code?"}
                </span>
                {resendTimer > 0 ? (
                  <span className="font-bold text-slate-400">
                    {lang === 'hi' ? `${resendTimer} सेकंड में भेजें` : `Resend in ${resendTimer}s`}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSendPhoneOtp()}
                    className="font-extrabold text-emerald-700 hover:underline inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{lang === 'hi' ? 'दोबारा OTP भेजें' : 'Resend OTP'}</span>
                  </button>
                )}
              </div>

              {error && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleVerifyPhoneOtp()}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition"
              >
                {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                <span>
                  {isBusy
                    ? lang === 'hi'
                      ? 'जाँच हो रही है...'
                      : 'Verifying...'
                    : lang === 'hi'
                    ? 'OTP वेरीफाई करें'
                    : 'Verify & Continue'}
                </span>
              </button>
            </div>
          )}

          {/* STEP 3 (Optional): 4-DIGIT SECURITY PIN */}
          {step === 'pin' && (
            <div className="space-y-4">
              <div className="text-center">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-2">
                  <KeyRound className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {lang === 'hi' ? '4-अंक सिक्योरिटी PIN दर्ज करें' : 'Enter Your 4-Digit Security PIN'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'hi'
                    ? 'अतिरिक्त सुरक्षा के लिए अपना सेट किया हुआ PIN डालें।'
                    : 'Extra 2-step security lock enabled on your account.'}
                </p>
              </div>

              <div className="grid grid-cols-4 gap-3 max-w-[240px] mx-auto">
                {pinDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      pinInputRefs.current[idx] = el;
                    }}
                    type="password"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handlePinChange(idx, e.target.value)}
                    onKeyDown={(e) => handlePinKeyDown(idx, e)}
                    aria-label={`PIN digit ${idx + 1}`}
                    className="h-12 text-center text-xl font-extrabold rounded-xl border-2 border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-600 focus:outline-none text-slate-900"
                  />
                ))}
              </div>

              {error && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl text-center">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={verifyPin}
                className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm shadow-lg transition"
              >
                {lang === 'hi' ? 'PIN कन्फर्म करें' : 'Confirm Security PIN'}
              </button>
            </div>
          )}

          {/* SUCCESS STATE */}
          {step === 'verified' && (
            <div className="py-6 text-center space-y-2">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                {lang === 'hi' ? 'वेरिफिकेशन सफल!' : 'Verification Complete!'}
              </h3>
              <p className="text-xs text-slate-500">
                {verifiedIdentifier} {lang === 'hi' ? 'सुरक्षित रूप से वेरीफाई हो गया।' : 'is now verified.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
