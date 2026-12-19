import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Gift,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { validateReferralCodeInSupabase } from '../lib/supabaseService';
import { isValidIndianPhone, sanitizePhone, sanitizeText } from '../utils/sanitize';

type AuthMode = 'signin' | 'signup';
type AuthStep = 'input' | 'otp' | 'verified';

type DetectedTarget =
  | { channel: 'email'; email: string; display: string }
  | { channel: 'phone'; raw10: string; e164: string; display: string };

const RESEND_COOLDOWN_SECONDS = 60;

/**
 * Auto-detects whether the user entered an Email address or a 10-digit Indian mobile number
 * (automatically prefixing `+91` for Indian numbers, or normalizing `+91XXXXXXXXXX` / `91XXXXXXXXXX`).
 */
function detectAuthTarget(rawInput: string): DetectedTarget | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (trimmed.includes('@')) {
    const cleanEmail = trimmed.toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return {
        channel: 'email',
        email: cleanEmail,
        display: cleanEmail,
      };
    }
    return null;
  }

  // Only treat as phone if it contains digits and no letters
  if (/[a-zA-Z]/.test(trimmed)) return null;

  const digitsOnly = trimmed.replace(/\D/g, '');
  let raw10 = '';
  if (digitsOnly.length === 10) {
    raw10 = digitsOnly;
  } else if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
    raw10 = digitsOnly.slice(2);
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
    raw10 = digitsOnly.slice(1);
  }

  if (isValidIndianPhone(raw10)) {
    return {
      channel: 'phone',
      raw10,
      e164: `+91${raw10}`,
      display: `+91 ${raw10}`,
    };
  }

  return null;
}

function formatOtpAuthError(
  rawMessage: string,
  channel: 'email' | 'phone',
  lang: 'en' | 'hi'
): string {
  const lower = rawMessage.toLowerCase();

  // Phone SMS provider not configured or disabled in Supabase Auth
  if (
    channel === 'phone' &&
    (lower.includes('phone provider') ||
      lower.includes('sms provider') ||
      lower.includes('unsupported phone') ||
      lower.includes('phone logins are disabled') ||
      lower.includes('phone signups are disabled') ||
      lower.includes('twilio') ||
      lower.includes('vonage') ||
      lower.includes('messagebird') ||
      lower.includes('textlocal') ||
      lower.includes('sms_send_failed') ||
      lower.includes('error sending confirmation sms'))
  ) {
    return lang === 'hi'
      ? 'Supabase में Phone SMS OTP प्रदाता अभी कॉन्फ़िगर नहीं है। कृपया अभी के लिए अपने ईमेल पते से Email OTP द्वारा लॉगिन करें।'
      : 'Phone SMS OTP provider is not configured in Supabase yet. Please enter your Email address to sign in with Email OTP instead.';
  }

  if (lower.includes('signups not allowed') || lower.includes('user not found')) {
    return lang === 'hi'
      ? 'इस ईमेल या मोबाइल से कोई अकाउंट नहीं मिला। नया अकाउंट बनाने के लिए "Sign Up" टैब चुनें।'
      : 'No account found for this email or phone. Switch to "Sign Up" to create a new Asho account.';
  }

  if (lower.includes('otp_expired') || lower.includes('token has expired') || lower.includes('expired')) {
    return lang === 'hi'
      ? 'यह OTP समाप्त हो गया है। कृपया नया OTP मँगवाएं (Resend OTP)।'
      : 'This OTP has expired. Please tap Resend OTP to get a fresh 6-digit code.';
  }

  if (lower.includes('invalid') && (lower.includes('otp') || lower.includes('token'))) {
    return lang === 'hi'
      ? 'गलत 6-अंकीय OTP। कृपया सही कोड जाँच कर फिर डालें।'
      : 'Invalid 6-digit OTP. Please double-check the code and try again.';
  }

  if (lower.includes('rate limit') || lower.includes('security purposes') || lower.includes('too many')) {
    return lang === 'hi'
      ? 'बहुत अधिक प्रयास हुए हैं। कृपया 60 सेकंड प्रतीक्षा करके फिर प्रयास करें।'
      : 'Too many OTP requests. Please wait 60 seconds and try again.';
  }

  if (lower.includes('email logins are disabled') || lower.includes('email signups are disabled')) {
    return 'Email OTP login is currently disabled in Supabase Auth settings.';
  }

  return rawMessage;
}

/**
 * Unified Email + Phone (+91) 6-Digit OTP Authentication Modal (`signInWithOtp` + `verifyOtp`).
 * Automatically syncs `public.profiles`, referral codes, role-based access, and redirect flows.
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

  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [step, setStep] = useState<AuthStep>('input');

  const [identifierInput, setIdentifierInput] = useState('');
  const [fullName, setFullName] = useState('');
  const [optionalPhone, setOptionalPhone] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [referralHint, setReferralHint] = useState('');

  const [pendingTarget, setPendingTarget] = useState<DetectedTarget | null>(null);
  const [verifiedRefForSignup, setVerifiedRefForSignup] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);

  const [isBusy, setIsBusy] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [verifiedLabel, setVerifiedLabel] = useState('');

  // Reset modal state whenever opened
  useEffect(() => {
    if (!activeChallenge) return;
    const urlRef =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('ref')?.trim().toUpperCase() || ''
        : '';

    const initialPhone = sanitizePhone(activeChallenge.phone || savedCustomer.phone || '');
    setAuthMode(urlRef ? 'signup' : 'signin');
    setStep('input');
    setIdentifierInput(initialPhone.length === 10 ? initialPhone : '');
    setFullName(savedCustomer.name || '');
    setOptionalPhone(initialPhone);
    setReferralCode(urlRef.replace(/[^A-Z0-9_-]/g, '').slice(0, 24));
    setReferralHint('');
    setPendingTarget(null);
    setVerifiedRefForSignup(null);
    setOtpInput('');
    setResendSeconds(0);
    setError('');
    setInfoMsg('');
    setIsBusy(false);
    setIsResending(false);
  }, [activeChallenge, savedCustomer.name, savedCustomer.phone]);

  // 60-second Resend OTP countdown timer
  useEffect(() => {
    if (step !== 'otp' || resendSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step, resendSeconds]);

  const liveDetected = useMemo(() => detectAuthTarget(identifierInput), [identifierInput]);

  if (!activeChallenge) return null;

  const finishSuccess = (identifier: string) => {
    setVerifiedLabel(identifier);
    setStep('verified');
    window.setTimeout(() => {
      completeTwoStepVerification(identifier);
    }, 550);
  };

  const dispatchOtp = async (
    target: DetectedTarget,
    metadata?: Record<string, string>
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        ok: false,
        errorMessage:
          'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment variables.',
      };
    }

    const shouldCreateUser = authMode === 'signup';
    const hasMeta = Boolean(metadata && Object.keys(metadata).length > 0);

    if (target.channel === 'email') {
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        email: target.email,
        options: {
          shouldCreateUser,
          ...(hasMeta ? { data: metadata } : {}),
        },
      });
      if (otpErr) {
        return { ok: false, errorMessage: formatOtpAuthError(otpErr.message, 'email', lang) };
      }
      return { ok: true };
    }

    // Phone OTP with automatic +91 E.164 formatting
    const { error: phoneErr } = await supabase.auth.signInWithOtp({
      phone: target.e164,
      options: {
        shouldCreateUser,
        ...(hasMeta ? { data: metadata } : {}),
      },
    });
    if (phoneErr) {
      return { ok: false, errorMessage: formatOtpAuthError(phoneErr.message, 'phone', lang) };
    }
    return { ok: true };
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const detected = detectAuthTarget(identifierInput);
    if (!detected) {
      setError(
        lang === 'hi'
          ? 'कृपया सही ईमेल पता या 10 अंकों का भारतीय मोबाइल नंबर डालें।'
          : 'Please enter a valid Email address or 10-digit Indian mobile number.'
      );
      return;
    }

    const cleanName = sanitizeText(fullName, 80);
    const cleanOptionalPhone = sanitizePhone(optionalPhone);
    let signupMeta: Record<string, string> | undefined;

    if (authMode === 'signup') {
      if (cleanName.length < 2) {
        setError(lang === 'hi' ? 'कृपया अपना पूरा नाम लिखें।' : 'Please enter your full name.');
        return;
      }
      if (detected.channel === 'email' && cleanOptionalPhone && !isValidIndianPhone(cleanOptionalPhone)) {
        setError(
          lang === 'hi'
            ? 'कृपया सही 10 अंकों का मोबाइल नंबर डालें।'
            : 'Please enter a valid 10-digit mobile number.'
        );
        return;
      }

      let validRef: string | null = null;
      const cleanRef = referralCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (cleanRef) {
        setIsBusy(true);
        const check = await validateReferralCodeInSupabase(cleanRef);
        setIsBusy(false);
        if (!check.valid) {
          setError(check.message || 'Invalid referral code.');
          return;
        }
        validRef = check.code || cleanRef;
        setReferralHint(check.message);
      }

      setVerifiedRefForSignup(validRef);
      const phoneForMeta =
        detected.channel === 'phone'
          ? detected.raw10
          : cleanOptionalPhone.length === 10
          ? cleanOptionalPhone
          : '';

      signupMeta = {
        full_name: cleanName,
        ...(phoneForMeta ? { phone: phoneForMeta } : {}),
        ...(validRef ? { referred_by_code: validRef } : {}),
      };
    } else {
      setVerifiedRefForSignup(null);
    }

    setIsBusy(true);
    try {
      const sent = await dispatchOtp(detected, signupMeta);
      if (!sent.ok) {
        setError(sent.errorMessage || 'Could not send OTP right now.');
        return;
      }

      setPendingTarget(detected);
      setOtpInput('');
      setResendSeconds(RESEND_COOLDOWN_SECONDS);
      setStep('otp');
      setInfoMsg(
        detected.channel === 'email'
          ? lang === 'hi'
            ? `${detected.display} पर 6-अंकीय OTP भेजा गया है। अपना इनबॉक्स (या Spam) जाँचें।`
            : `6-digit OTP sent to ${detected.display}. Check your inbox (and spam folder).`
          : lang === 'hi'
          ? `${detected.display} पर SMS द्वारा 6-अंकीय OTP भेजा गया है।`
          : `6-digit OTP sent via SMS to ${detected.display}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach authentication server.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (!pendingTarget || resendSeconds > 0 || isResending) return;
    setError('');
    setInfoMsg('');
    setIsResending(true);

    try {
      const cleanName = sanitizeText(fullName, 80);
      const cleanOptionalPhone = sanitizePhone(optionalPhone);
      const phoneForMeta =
        pendingTarget.channel === 'phone'
          ? pendingTarget.raw10
          : cleanOptionalPhone.length === 10
          ? cleanOptionalPhone
          : '';

      const signupMeta =
        authMode === 'signup'
          ? {
              ...(cleanName.length >= 2 ? { full_name: cleanName } : {}),
              ...(phoneForMeta ? { phone: phoneForMeta } : {}),
              ...(verifiedRefForSignup ? { referred_by_code: verifiedRefForSignup } : {}),
            }
          : undefined;

      const sent = await dispatchOtp(pendingTarget, signupMeta);
      if (!sent.ok) {
        setError(sent.errorMessage || 'Could not resend OTP right now.');
        return;
      }

      setOtpInput('');
      setResendSeconds(RESEND_COOLDOWN_SECONDS);
      setInfoMsg(
        lang === 'hi'
          ? `${pendingTarget.display} पर नया 6-अंकीय OTP फिर से भेजा गया है।`
          : `Fresh 6-digit OTP resent to ${pendingTarget.display}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend OTP right now.');
    } finally {
      setIsResending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTarget) return;

    const cleanToken = otpInput.replace(/\D/g, '').slice(0, 6);
    if (cleanToken.length !== 6) {
      setError(
        lang === 'hi'
          ? 'कृपया पूरा 6-अंकीय OTP दर्ज करें।'
          : 'Please enter the complete 6-digit OTP.'
      );
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setError('Supabase is not configured.');
      return;
    }

    setError('');
    setInfoMsg('');
    setIsBusy(true);

    try {
      let verifiedUser: {
        email?: string | null;
        phone?: string | null;
        user_metadata?: Record<string, unknown>;
      } | null = null;

      if (pendingTarget.channel === 'email') {
        let { data, error: verifyErr } = await supabase.auth.verifyOtp({
          email: pendingTarget.email,
          token: cleanToken,
          type: 'email',
        });

        // Fallback if project email OTP template expects type `'signup'` on brand-new accounts
        if (verifyErr && authMode === 'signup') {
          const retry = await supabase.auth.verifyOtp({
            email: pendingTarget.email,
            token: cleanToken,
            type: 'signup',
          });
          if (!retry.error) {
            data = retry.data;
            verifyErr = null;
          }
        }

        if (verifyErr) {
          setError(formatOtpAuthError(verifyErr.message, 'email', lang));
          return;
        }
        verifiedUser = data.user ?? data.session?.user ?? null;
      } else {
        const { data, error: verifyErr } = await supabase.auth.verifyOtp({
          phone: pendingTarget.e164,
          token: cleanToken,
          type: 'sms',
        });

        if (verifyErr) {
          setError(formatOtpAuthError(verifyErr.message, 'phone', lang));
          return;
        }
        verifiedUser = data.user ?? data.session?.user ?? null;
      }

      // Keep local customer checkout fields & auth metadata cleanly synced
      const cleanName = sanitizeText(fullName, 80);
      const cleanOptionalPhone = sanitizePhone(optionalPhone);
      const metaName = sanitizeText(String(verifiedUser?.user_metadata?.full_name ?? ''), 80);
      const metaPhone = sanitizePhone(
        String(verifiedUser?.phone || verifiedUser?.user_metadata?.phone || '')
      );

      const finalName =
        (authMode === 'signup' && cleanName.length >= 2 ? cleanName : metaName) || undefined;
      const finalPhone =
        pendingTarget.channel === 'phone'
          ? pendingTarget.raw10
          : metaPhone.length === 10
          ? metaPhone
          : cleanOptionalPhone.length === 10
          ? cleanOptionalPhone
          : undefined;

      if (finalName || finalPhone) {
        updateSavedCustomerProfile({
          name: finalName,
          phone: finalPhone,
        });
      }

      finishSuccess(
        pendingTarget.channel === 'phone' ? pendingTarget.raw10 : pendingTarget.email
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed. Please retry.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/55 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-[430px] bg-white rounded-2xl shadow-xl border border-[#E8ECF0] overflow-hidden max-h-[90vh] flex flex-col">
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
            <span>
              {lang === 'hi' ? 'ईमेल या मोबाइल OTP वेरिफिकेशन' : 'Email & Phone OTP Verification'}
            </span>
          </div>

          <h2 className="font-heading text-[17px] font-bold text-[#111827] pr-8">
            {step === 'otp'
              ? lang === 'hi'
                ? '6-अंकीय OTP दर्ज करें'
                : 'Enter 6-Digit OTP'
              : authMode === 'signin'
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
                  setAuthMode('signin');
                  setError('');
                  setInfoMsg('');
                }}
                className={`py-2 px-3 rounded-lg text-[12px] font-semibold transition ${
                  authMode === 'signin'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {lang === 'hi' ? 'साइन इन' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setError('');
                  setInfoMsg('');
                }}
                className={`py-2 px-3 rounded-lg text-[12px] font-semibold transition ${
                  authMode === 'signup'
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
          {/* STEP 1: IDENTIFIER (EMAIL OR 10-DIGIT INDIAN PHONE) */}
          {step === 'input' && (
            <form onSubmit={(e) => void handleRequestOtp(e)} className="space-y-3.5">
              {authMode === 'signup' && (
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
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-[11px] font-semibold text-[#6B7280]">
                    {lang === 'hi'
                      ? 'ईमेल पता या 10-अंकीय मोबाइल नंबर *'
                      : 'Email Address or 10-Digit Mobile Number *'}
                  </label>
                  {liveDetected && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F0FDF4] text-[#15803D] border border-green-200">
                      {liveDetected.channel === 'email' ? 'Email OTP' : 'Phone OTP (+91)'}
                    </span>
                  )}
                </div>
                <div className="relative">
                  {liveDetected?.channel === 'phone' ? (
                    <Smartphone className="w-4 h-4 text-[#15803D] absolute left-3 top-1/2 -translate-y-1/2" />
                  ) : (
                    <Mail className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                  )}
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={identifierInput}
                    onChange={(e) => {
                      setIdentifierInput(e.target.value);
                      setError('');
                      setInfoMsg('');
                    }}
                    placeholder="you@example.com or 9876543210"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#E8ECF0] text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
                <p className="text-[10px] text-[#6B7280] mt-1">
                  {liveDetected?.channel === 'phone'
                    ? lang === 'hi'
                      ? `ऑटो-फ़ॉर्मेट: ${liveDetected.display} पर 6-अंकीय SMS OTP भेजा जाएगा।`
                      : `Auto-prefixed ${liveDetected.display} — we will send a 6-digit SMS OTP.`
                    : lang === 'hi'
                    ? '10 अंकों का नंबर डालने पर +91 अपने आप जुड़ जाएगा, या ईमेल पर OTP पाएं।'
                    : 'Enter a 10-digit Indian phone number (auto +91) or Email to receive a 6-digit OTP.'}
                </p>
              </div>

              {authMode === 'signup' && liveDetected?.channel === 'email' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                    {lang === 'hi'
                      ? 'मोबाइल नंबर (डिलीवरी कॉल के लिए — वैकल्पिक)'
                      : 'Mobile Number (for delivery calls — optional)'}
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={optionalPhone}
                    onChange={(e) => {
                      setOptionalPhone(e.target.value.replace(/\D/g, ''));
                      setError('');
                    }}
                    placeholder="10-digit mobile"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2.5 text-[13px] tabular-nums text-[#111827] focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              )}

              {authMode === 'signup' && (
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

              {error && (
                <div className="text-[12px] font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2.5 rounded-xl flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition"
              >
                {isBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                <span>
                  {isBusy
                    ? lang === 'hi'
                      ? 'OTP भेजा जा रहा है...'
                      : 'Sending OTP...'
                    : liveDetected?.channel === 'phone'
                    ? lang === 'hi'
                      ? 'SMS OTP भेजें'
                      : 'Send Phone OTP'
                    : liveDetected?.channel === 'email'
                    ? lang === 'hi'
                      ? 'ईमेल OTP भेजें'
                      : 'Send Email OTP'
                    : lang === 'hi'
                    ? '6-अंकीय OTP भेजें'
                    : 'Send 6-Digit OTP'}
                </span>
              </button>

              <button
                type="button"
                onClick={closeTwoStepChallenge}
                className="w-full py-2 text-[12px] font-medium text-[#6B7280] hover:text-[#111827] transition"
              >
                {lang === 'hi' ? 'पहले मेन्यू देखें (बंद करें)' : 'Browse menu first'}
              </button>
            </form>
          )}

          {/* STEP 2: 6-DIGIT OTP VERIFICATION + 60-SECOND RESEND TIMER */}
          {step === 'otp' && pendingTarget && (
            <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4">
              <div className="rounded-xl bg-[#F5F7FA] border border-[#E8ECF0] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">
                    {pendingTarget.channel === 'email' ? 'Email OTP Sent To' : 'SMS OTP Sent To'}
                  </p>
                  <p className="text-[13px] font-bold text-[#111827] truncate">
                    {pendingTarget.display}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStep('input');
                    setOtpInput('');
                    setError('');
                    setInfoMsg('');
                  }}
                  className="shrink-0 px-2.5 py-1.5 rounded-lg bg-white border border-[#E8ECF0] hover:border-slate-300 text-[11px] font-semibold text-[#EA580C] inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>{lang === 'hi' ? 'बदलें' : 'Change'}</span>
                </button>
              </div>

              <div>
                <label
                  htmlFor="auth-otp-input"
                  className="block text-[11px] font-semibold text-[#6B7280] mb-1.5 text-center"
                >
                  {lang === 'hi' ? '6-अंकीय OTP कोड दर्ज करें' : 'Enter 6-Digit Verification Code'}
                </label>
                <input
                  id="auth-otp-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  maxLength={6}
                  pattern="\d{6}"
                  value={otpInput}
                  onChange={(e) => {
                    setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setError('');
                  }}
                  placeholder="• • • • • •"
                  className="w-full rounded-xl border-2 border-[#E8ECF0] focus:border-[#EA580C] bg-white px-4 py-3 text-center font-mono text-[24px] font-extrabold tracking-[0.4em] text-[#111827] placeholder:tracking-[0.3em] placeholder:text-slate-300 focus:outline-none transition"
                />
              </div>

              {infoMsg && !error && (
                <p className="text-[12px] font-medium text-[#15803D] bg-[#F0FDF4] border border-green-200 px-3 py-2 rounded-xl">
                  {infoMsg}
                </p>
              )}

              {error && (
                <div className="text-[12px] font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2.5 rounded-xl flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy || otpInput.length !== 6}
                className="w-full py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-55 text-white font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition"
              >
                {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {isBusy
                    ? lang === 'hi'
                      ? 'वेरिफाई हो रहा है...'
                      : 'Verifying OTP...'
                    : lang === 'hi'
                    ? 'OTP वेरिफाई करें और आगे बढ़ें'
                    : 'Verify OTP & Continue'}
                </span>
              </button>

              {/* 60-Second Resend OTP Timer */}
              <div className="flex items-center justify-between pt-1 text-[12px]">
                <span className="text-[#6B7280]">
                  {lang === 'hi' ? 'OTP नहीं मिला?' : "Didn't receive OTP?"}
                </span>
                <button
                  type="button"
                  disabled={resendSeconds > 0 || isResending}
                  onClick={() => void handleResendOtp()}
                  className="font-semibold text-[#EA580C] hover:text-[#C2410C] disabled:text-[#6B7280] disabled:cursor-not-allowed inline-flex items-center gap-1 tabular-nums transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                  <span>
                    {isResending
                      ? lang === 'hi'
                        ? 'भेजा जा रहा है...'
                        : 'Resending...'
                      : resendSeconds > 0
                      ? lang === 'hi'
                        ? `${resendSeconds}s में फिर भेजें`
                        : `Resend OTP in ${resendSeconds}s`
                      : lang === 'hi'
                      ? 'OTP फिर भेजें'
                      : 'Resend OTP'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: VERIFIED */}
          {step === 'verified' && (
            <div className="py-6 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-[#F0FDF4] text-[#15803D] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <p className="font-heading text-[16px] font-bold text-[#111827]">
                {lang === 'hi' ? 'OTP वेरिफाई हो गया!' : 'Verified & Signed In!'}
              </p>
              <p className="text-[12px] text-[#6B7280]">{verifiedLabel}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
