import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TwoStepPurpose } from '../types';

function generateOtp6(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

const PURPOSE_LABELS: Record<TwoStepPurpose, { en: string; hi: string }> = {
  account: {
    en: 'Verify Your Account (2-Step Security)',
    hi: 'अपना अकाउंट वेरीफाई करें (2-स्टेप सुरक्षा)',
  },
  order: {
    en: 'Verify Phone to Confirm Order',
    hi: 'ऑर्डर कन्फर्म करने के लिए नंबर वेरीफाई करें',
  },
  photo_order: {
    en: 'Verify Phone to Send Photo Order',
    hi: 'फोटो ऑर्डर भेजने के लिए नंबर वेरीफाई करें',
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

  const [step, setStep] = useState<'phone' | 'otp' | 'pin' | 'verified'>('phone');
  const [phone, setPhone] = useState<string>('');
  const [generatedOtp, setGeneratedOtp] = useState<string>('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '']);
  const [resendTimer, setResendTimer] = useState<number>(0);
  const [attemptsLeft, setAttemptsLeft] = useState<number>(5);
  const [error, setError] = useState<string>('');

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const pinInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Initialize modal when a new challenge opens
  useEffect(() => {
    if (!activeChallenge) return;
    const initialPhone = activeChallenge.phone.replace(/\D/g, '').slice(0, 10);
    setPhone(initialPhone);
    setError('');
    setOtpDigits(['', '', '', '', '', '']);
    setPinDigits(['', '', '', '']);
    setAttemptsLeft(5);

    if (/^\d{10}$/.test(initialPhone) && !activeChallenge.allowEditPhone) {
      // Auto-send Step 2 OTP immediately when a valid phone was already typed in checkout
      const code = generateOtp6();
      setGeneratedOtp(code);
      setStep('otp');
      setResendTimer(30);
    } else {
      setGeneratedOtp('');
      setStep('phone');
      setResendTimer(0);
    }
  }, [activeChallenge]);

  // Countdown for OTP resend
  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = setInterval(() => {
      setResendTimer((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [resendTimer]);

  // Auto-focus first OTP or PIN box on step change
  useEffect(() => {
    if (step === 'otp') {
      setTimeout(() => otpInputRefs.current[0]?.focus(), 80);
    } else if (step === 'pin') {
      setTimeout(() => pinInputRefs.current[0]?.focus(), 80);
    }
  }, [step]);

  if (!activeChallenge) return null;

  const sendOtp = () => {
    const cleaned = phone.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleaned)) {
      setError(
        lang === 'hi'
          ? 'कृपया सही 10 अंकों का मोबाइल नंबर डालें।'
          : 'Please enter a valid 10-digit Indian mobile number.'
      );
      return;
    }
    const code = generateOtp6();
    setPhone(cleaned);
    setGeneratedOtp(code);
    setOtpDigits(['', '', '', '', '', '']);
    setAttemptsLeft(5);
    setResendTimer(30);
    setError('');
    setStep('otp');
  };

  const handleOtpChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    if (clean.length > 1) {
      // Support pasting full 6-digit OTP
      const pasted = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      pasted.forEach((d, i) => {
        next[i] = d;
      });
      setOtpDigits(next);
      setError('');
      const focusIdx = Math.min(pasted.length, 5);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    setError('');

    if (clean && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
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
    if (clean && index < 3) {
      pinInputRefs.current[index + 1]?.focus();
    }
  };

  const handlePinKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !pinDigits[index] && index > 0) {
      pinInputRefs.current[index - 1]?.focus();
    }
  };

  const finishVerification = () => {
    setStep('verified');
    setTimeout(() => {
      completeTwoStepVerification(phone);
    }, 650);
  };

  const verifyOtp = () => {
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

    if (entered !== generatedOtp) {
      const nextAttempts = attemptsLeft - 1;
      setAttemptsLeft(nextAttempts);
      setError(
        lang === 'hi'
          ? `गलत OTP। ${nextAttempts} प्रयास बाकी हैं।`
          : `Incorrect OTP. ${nextAttempts} attempt(s) remaining.`
      );
      return;
    }

    setError('');
    // If user also configured a 4-digit Security PIN on this phone, require it as an extra lock
    if (security.securityPin && activeChallenge.purpose !== 'account') {
      setPinDigits(['', '', '', '']);
      setStep('pin');
    } else {
      finishVerification();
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
    finishVerification();
  };

  const handleAutoFillDemoOtp = () => {
    if (!generatedOtp) return;
    setOtpDigits(generatedOtp.split(''));
    setError('');
  };

  const maskedPhone = phone.length === 10 ? `+91 ${phone.slice(0, 2)}••••${phone.slice(6)}` : phone;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-[440px] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-4 relative">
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
            <span>{lang === 'hi' ? '2-स्टेप वेरिफिकेशन सुरक्षा' : '2-STEP VERIFICATION'}</span>
          </div>

          <h2 className="text-base font-extrabold pr-8">
            {PURPOSE_LABELS[activeChallenge.purpose][lang]}
          </h2>

          {/* Step Indicator Pills */}
          <div className="mt-2.5 flex items-center gap-2 text-[10px] font-bold">
            <span
              className={`px-2 py-0.5 rounded-full ${
                step === 'phone' ? 'bg-emerald-500 text-slate-950' : 'bg-white/15 text-emerald-200'
              }`}
            >
              1. {lang === 'hi' ? 'मोबाइल नंबर' : 'Mobile'}
            </span>
            <span className="text-slate-500">→</span>
            <span
              className={`px-2 py-0.5 rounded-full ${
                step === 'otp'
                  ? 'bg-emerald-500 text-slate-950'
                  : step === 'pin' || step === 'verified'
                  ? 'bg-white/15 text-emerald-200'
                  : 'bg-white/5 text-slate-400'
              }`}
            >
              2. {lang === 'hi' ? '6-अंक OTP' : '6-Digit OTP'}
            </span>
            {security.securityPin && activeChallenge.purpose !== 'account' && (
              <>
                <span className="text-slate-500">→</span>
                <span
                  className={`px-2 py-0.5 rounded-full ${
                    step === 'pin'
                      ? 'bg-emerald-500 text-slate-950'
                      : step === 'verified'
                      ? 'bg-white/15 text-emerald-200'
                      : 'bg-white/5 text-slate-400'
                  }`}
                >
                  3. PIN
                </span>
              </>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* STEP 1: Enter Mobile Number */}
          {step === 'phone' && (
            <div className="space-y-3.5">
              <p className="text-xs text-slate-600 leading-relaxed">
                {lang === 'hi'
                  ? 'अपने खाते और ऑर्डर को सुरक्षित रखने के लिए 10 अंकों का मोबाइल नंबर डालें। हम 6 अंकों का OTP भेजेंगे।'
                  : 'Enter your 10-digit mobile number to receive a one-time 6-digit security code.'}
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
                onClick={sendOtp}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/20 transition"
              >
                {lang === 'hi' ? '6-अंक का OTP भेजें →' : 'Send 6-Digit OTP →'}
              </button>
            </div>
          )}

          {/* STEP 2: Enter 6-Digit OTP */}
          {step === 'otp' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-600">
                  {lang === 'hi' ? 'OTP भेजा गया:' : 'OTP sent to'}{' '}
                  <span className="font-extrabold text-slate-900">{maskedPhone}</span>
                </p>
                {activeChallenge.allowEditPhone && (
                  <button
                    type="button"
                    onClick={() => {
                      setStep('phone');
                      setError('');
                    }}
                    className="text-xs font-bold text-emerald-700 hover:underline"
                  >
                    {lang === 'hi' ? 'नंबर बदलें' : 'Change'}
                  </button>
                )}
              </div>

              {/* Demo SMS Notification Strip (Replace with MSG91 / Twilio / Firebase SMS in production) */}
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold text-amber-800 uppercase flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    {lang === 'hi' ? 'डेमो SMS कोड (टेस्टिंग के लिए)' : 'DEMO SMS CODE (LOCAL MODE)'}
                  </p>
                  <p className="text-xs text-amber-950 font-semibold mt-0.5">
                    {lang === 'hi' ? 'आपका Asho OTP है:' : 'Your Asho OTP is:'}{' '}
                    <span className="font-mono font-extrabold text-sm tracking-widest bg-white px-2 py-0.5 rounded-lg border border-amber-300">
                      {generatedOtp}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAutoFillDemoOtp}
                  className="shrink-0 px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold transition"
                >
                  {lang === 'hi' ? 'ऑटो-फिल' : 'Auto-fill'}
                </button>
              </div>

              {/* 6-Digit OTP Boxes */}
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

              {/* Resend Countdown */}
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
                    onClick={sendOtp}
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
                onClick={verifyOtp}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition"
              >
                <Lock className="w-4 h-4" />
                <span>{lang === 'hi' ? 'OTP वेरीफाई करें' : 'Verify & Continue'}</span>
              </button>
            </div>
          )}

          {/* STEP 3 (Optional): 4-Digit Security PIN */}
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
                {lang === 'hi' ? '2-स्टेप वेरिफिकेशन सफल!' : '2-Step Verification Complete!'}
              </h3>
              <p className="text-xs text-slate-500">
                {maskedPhone} {lang === 'hi' ? 'सुरक्षित रूप से वेरीफाई हो गया।' : 'is now verified.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
