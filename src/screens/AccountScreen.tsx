import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bike,
  CheckCircle2,
  ChevronRight,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Package,
  ShieldAlert,
  ShieldCheck,
  Store,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CATEGORIES } from '../data/catalog';
import { CategoryId } from '../types';
import { t } from '../data/translations';

export const AccountScreen: React.FC = () => {
  const {
    lang,
    toggleLang,
    locations,
    getLocationById,
    catalogSource,
    currentVillage,
    setVillageModalOpen,
    orders,
    setActiveTrackerOrderId,
    shopRegistrations,
    deliveryApplications,
    registerShop,
    applyDeliveryPartner,
    authUser,
    isAuthLoading,
    signOutAuth,
    security,
    isPhoneVerified,
    requestTwoStepVerification,
    toggleTwoStepEnabled,
    toggleRequireOtpEveryOrder,
    updateSecurityPin,
    clearVerifiedSession,
    openAccountVerification,
  } = useApp();

  const [partnerTab, setPartnerTab] = useState<'shop' | 'delivery'>('shop');
  const [pinDraft, setPinDraft] = useState('');
  const [showPinEditor, setShowPinEditor] = useState(false);
  const [pinError, setPinError] = useState('');

  // Shop form state
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [shopVillage, setShopVillage] = useState(currentVillage.id);
  const [shopCategory, setShopCategory] = useState<CategoryId>('kirana');
  const [shopLandmark, setShopLandmark] = useState('');
  const [shopError, setShopError] = useState('');

  // Delivery boy form state
  const [riderName, setRiderName] = useState('');
  const [riderPhone, setRiderPhone] = useState('');
  const [riderVillage, setRiderVillage] = useState(currentVillage.id);
  const [riderVehicle, setRiderVehicle] = useState<'bike' | 'scooter' | 'cycle' | 'erickshaw'>(
    'bike'
  );
  const [riderShift, setRiderShift] = useState<'full_time' | 'part_time'>('full_time');
  const [riderError, setRiderError] = useState('');

  useEffect(() => {
    setShopVillage(currentVillage.id);
    setRiderVillage(currentVillage.id);
  }, [currentVillage.id]);

  const submitShopConfirmed = () => {
    registerShop({
      shopName: shopName.trim(),
      ownerName: ownerName.trim(),
      phone: shopPhone.trim(),
      villageId: shopVillage,
      category: shopCategory,
      landmark: shopLandmark.trim() || 'Main Market',
    });
    setShopName('');
    setOwnerName('');
    setShopPhone('');
    setShopLandmark('');
  };

  const handleShopSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim() || !ownerName.trim() || !/^\d{10}$/.test(shopPhone.trim())) {
      setShopError(
        lang === 'hi'
          ? 'कृपया दुकान का नाम, मालिक का नाम और 10 अंकों का फोन नंबर भरें।'
          : 'Please fill shop name, owner name, and a valid 10-digit phone number.'
      );
      return;
    }
    setShopError('');
    if (security.twoStepEnabled && !isPhoneVerified(shopPhone.trim())) {
      requestTwoStepVerification({
        phone: shopPhone.trim(),
        purpose: 'partner',
        onSuccess: () => submitShopConfirmed(),
      });
      return;
    }
    submitShopConfirmed();
  };

  const submitRiderConfirmed = () => {
    applyDeliveryPartner({
      fullName: riderName.trim(),
      phone: riderPhone.trim(),
      villageId: riderVillage,
      vehicle: riderVehicle,
      shift: riderShift,
    });
    setRiderName('');
    setRiderPhone('');
  };

  const handleRiderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!riderName.trim() || !/^\d{10}$/.test(riderPhone.trim())) {
      setRiderError(
        lang === 'hi'
          ? 'कृपया अपना नाम और सही 10 अंकों का मोबाइल नंबर भरें।'
          : 'Please enter your full name and a valid 10-digit mobile number.'
      );
      return;
    }
    setRiderError('');
    if (security.twoStepEnabled && !isPhoneVerified(riderPhone.trim())) {
      requestTwoStepVerification({
        phone: riderPhone.trim(),
        purpose: 'partner',
        onSuccess: () => submitRiderConfirmed(),
      });
      return;
    }
    submitRiderConfirmed();
  };

  const handleSavePin = () => {
    if (!/^\d{4}$/.test(pinDraft)) {
      setPinError(lang === 'hi' ? 'कृपया 4 अंकों का PIN डालें।' : 'Please enter exactly 4 digits.');
      return;
    }
    setPinError('');
    updateSecurityPin(pinDraft);
    setPinDraft('');
    setShowPinEditor(false);
  };

  const stageLabel = (stage: string) => {
    if (stage === 'placed') return t('stagePlaced', lang);
    if (stage === 'packed') return t('stagePacked', lang);
    if (stage === 'out_for_delivery') return t('stageOut', lang);
    return t('stageDelivered', lang);
  };

  return (
    <div className="px-3.5 pt-3 pb-28 space-y-5">
      {/* Quick Village & Language Preferences */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
              <span>
                {t('brandName', lang)} • {t('brandTagline', lang)}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${
                  catalogSource === 'supabase'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {catalogSource === 'supabase' ? 'LIVE DB' : 'LOCAL'}
              </span>
            </p>
            <h1 className="text-base font-extrabold text-slate-900 mt-0.5">
              {lang === 'hi' ? 'मेरा अकाउंट व पार्टनर पोर्टल' : 'My Account & Partner Hub'}
            </h1>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setVillageModalOpen(true)}
            className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-emerald-400 text-left transition"
          >
            <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-emerald-600" />
              {lang === 'hi' ? 'गाँव बदलें' : 'Change Village'}
            </span>
            <p className="text-xs font-extrabold text-slate-900 truncate mt-0.5">
              {currentVillage.name[lang]}
            </p>
          </button>

          <button
            type="button"
            onClick={toggleLang}
            className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-emerald-400 text-left transition"
          >
            <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
              <Globe className="w-3 h-3 text-emerald-600" />
              {lang === 'hi' ? 'भाषा चुनें' : 'App Language'}
            </span>
            <p className="text-xs font-extrabold text-slate-900 mt-0.5">
              {lang === 'hi' ? 'हिंदी (Switch to EN)' : 'English (हिंदी में बदलें)'}
            </p>
          </button>
        </div>

        {/* Direct Link to /admin Shopkeeper & Admin Console */}
        <Link
          to="/admin"
          className="mt-1 flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition"
        >
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-extrabold">
              {lang === 'hi' ? 'दुकानदार / एडमिन पैनल खोलें' : 'Open Shopkeeper / Admin Console'}
            </span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-300" />
        </Link>
      </section>

      {/* 2-Step Verification & Supabase Auth Account Panel */}
      <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
        <div
          className={`px-4 py-3.5 flex items-center justify-between gap-2 ${
            authUser || security.verifiedPhone
              ? 'bg-emerald-50 border-b border-emerald-200/80'
              : 'bg-amber-50 border-b border-amber-200/80'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                authUser || security.verifiedPhone
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-500 text-white'
              }`}
            >
              {authUser || security.verifiedPhone ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <ShieldAlert className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-extrabold text-slate-900 truncate">
                  {lang === 'hi' ? 'अकाउंट व 2-स्टेप सुरक्षा' : 'Account & 2-Step Security'}
                </h2>
                {authUser && (
                  <span className="text-[9px] font-extrabold uppercase bg-emerald-600 text-white px-1.5 py-0.5 rounded-full shrink-0">
                    AUTH
                  </span>
                )}
              </div>
              <p className="text-[11px] font-semibold text-slate-600 truncate">
                {isAuthLoading
                  ? lang === 'hi'
                    ? 'सेशन जाँचा जा रहा है...'
                    : 'Checking session...'
                  : authUser
                  ? `${authUser.email || authUser.phone || `+91 ${security.verifiedPhone}`}`
                  : security.verifiedPhone
                  ? lang === 'hi'
                    ? `वेरिफाइड: +91 ${security.verifiedPhone} (${security.verifiedAt})`
                    : `Verified: +91 ${security.verifiedPhone} (${security.verifiedAt})`
                  : lang === 'hi'
                  ? 'Phone OTP या Email से साइन इन करें'
                  : 'Sign in with Phone OTP or Email'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openAccountVerification}
            className="shrink-0 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-extrabold transition"
          >
            {authUser || security.verifiedPhone
              ? lang === 'hi'
                ? 'बदलें'
                : 'Switch'
              : lang === 'hi'
              ? 'साइन इन'
              : 'Sign In'}
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Toggle: 2-Step Verification Active */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold text-slate-900">
                {lang === 'hi' ? '2-स्टेप OTP सुरक्षा चालू रखें' : 'Enable 2-Step OTP Protection'}
              </p>
              <p className="text-[11px] text-slate-500">
                {lang === 'hi'
                  ? 'नए नंबर से ऑर्डर व पार्टनर फॉर्म पर OTP ज़रूरी'
                  : 'Require 6-digit OTP for unverified numbers & partner signups'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={security.twoStepEnabled}
              onClick={toggleTwoStepEnabled}
              className={`w-11 h-6 rounded-full transition relative shrink-0 ${
                security.twoStepEnabled ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                  security.twoStepEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Toggle: Ask OTP on Every Order */}
          <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-slate-100">
            <div>
              <p className="text-xs font-extrabold text-slate-900">
                {lang === 'hi' ? 'हर ऑर्डर पर OTP माँगें' : 'Require OTP on Every Order'}
              </p>
              <p className="text-[11px] text-slate-500">
                {lang === 'hi'
                  ? 'फैमिली या शेयर किए गए फोन के लिए अतिरिक्त सुरक्षा'
                  : 'Recommended for shared family phones'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={security.requireOtpEveryOrder}
              disabled={!security.twoStepEnabled}
              onClick={toggleRequireOtpEveryOrder}
              className={`w-11 h-6 rounded-full transition relative shrink-0 disabled:opacity-40 ${
                security.requireOtpEveryOrder ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                  security.requireOtpEveryOrder ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Optional 4-Digit Security PIN (2nd Factor Lock) */}
          <div className="pt-2.5 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    {lang === 'hi' ? '4-अंक सिक्योरिटी PIN (अतिरिक्त लॉक)' : '4-Digit Security PIN'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {security.securityPin
                      ? lang === 'hi'
                        ? 'सक्रिय • OTP के बाद PIN भी माँगा जाएगा'
                        : 'Active • Requested after OTP during checkout'
                      : lang === 'hi'
                      ? 'ऑर्डर कन्फर्मेशन के लिए 4-अंक का PIN सेट करें'
                      : 'Add an extra 4-digit PIN lock on top of OTP'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {security.securityPin && (
                  <button
                    type="button"
                    onClick={() => updateSecurityPin(null)}
                    className="text-[11px] font-bold text-rose-600 hover:underline px-1.5"
                  >
                    {lang === 'hi' ? 'हटाएँ' : 'Remove'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowPinEditor((s) => !s);
                    setPinError('');
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-extrabold transition"
                >
                  {security.securityPin
                    ? lang === 'hi'
                      ? 'PIN बदलें'
                      : 'Update'
                    : lang === 'hi'
                    ? 'PIN सेट करें'
                    : 'Set PIN'}
                </button>
              </div>
            </div>

            {showPinEditor && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinDraft}
                    onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
                    placeholder={lang === 'hi' ? '4 अंक डालें (जैसे: 2468)' : 'Enter 4 digits (e.g., 2468)'}
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-extrabold tracking-widest focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleSavePin}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{lang === 'hi' ? 'सेव' : 'Save'}</span>
                  </button>
                </div>
                {pinError && <p className="text-[11px] font-bold text-rose-600">{pinError}</p>}
              </div>
            )}
          </div>

          {(authUser || security.verifiedPhone) && (
            <button
              type="button"
              onClick={() => void (authUser ? signOutAuth() : clearVerifiedSession())}
              className="w-full mt-1 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>
                {authUser
                  ? lang === 'hi'
                    ? 'साइन आउट करें (Supabase Auth)'
                    : 'Sign Out (Supabase Auth)'
                  : lang === 'hi'
                  ? 'वेरिफाइड सेशन लॉक / साइन आउट करें'
                  : 'Lock / Clear Verified Session'}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Order History & Live Tracker Access */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-extrabold text-slate-900 flex items-center gap-1.5">
            <Package className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'hi' ? 'मेरे ऑर्डर (स्टेटस ट्रैक करें)' : 'My Orders & Live Tracking'}</span>
          </h2>
          <span className="text-xs font-bold text-slate-400">{orders.length}</span>
        </div>

        {orders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center">
            <p className="text-xs font-bold text-slate-600">
              {lang === 'hi'
                ? 'अभी तक कोई ऑर्डर नहीं किया गया है।'
                : 'No orders placed yet. Place a cart or photo order to track it live!'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {orders.map((order) => (
              <button
                key={order.id}
                type="button"
                onClick={() => setActiveTrackerOrderId(order.id)}
                className="w-full text-left bg-white rounded-2xl border border-slate-200 hover:border-emerald-400 p-3.5 flex items-center justify-between gap-3 transition shadow-2xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-900">{order.id}</span>
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        order.stage === 'delivered'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {stageLabel(order.stage)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 truncate">
                    {order.type === 'photo'
                      ? lang === 'hi'
                        ? '📸 पर्ची / पर्चा फोटो ऑर्डर'
                        : '📸 Photo Parchi / Rx Order'
                      : `${order.items.reduce((s, i) => s + i.quantity, 0)} ${
                          lang === 'hi' ? 'आइटम' : 'items'
                        } • ₹${order.total}`}{' '}
                    • {order.villageName[lang]}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Partner Onboarding Section */}
      <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="bg-slate-900 text-white p-4">
          <p className="text-[10px] font-extrabold text-emerald-400 uppercase tracking-wider">
            {lang === 'hi' ? 'लोकल रोज़गार व व्यापार' : 'LOCAL BUSINESS & JOBS'}
          </p>
          <h2 className="text-base font-extrabold mt-0.5">{t('partnerSectionTitle', lang)}</h2>
          <p className="text-xs text-slate-300 mt-0.5">
            {lang === 'hi'
              ? 'अपने कस्बे व गाँव के साथ जुड़कर ऑनलाइन ऑर्डर बढ़ाएँ या डिलीवरी पार्टनर बनें।'
              : 'Onboard your town/village shop or register as a local delivery rider in 30 seconds.'}
          </p>

          <div className="grid grid-cols-2 gap-2 mt-3.5">
            <button
              type="button"
              onClick={() => setPartnerTab('shop')}
              className={`py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                partnerTab === 'shop'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'bg-white/10 text-white hover:bg-white/15'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              <span>{t('registerShopTab', lang)}</span>
            </button>
            <button
              type="button"
              onClick={() => setPartnerTab('delivery')}
              className={`py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                partnerTab === 'delivery'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'bg-white/10 text-white hover:bg-white/15'
              }`}
            >
              <Bike className="w-3.5 h-3.5" />
              <span>{t('joinDeliveryTab', lang)}</span>
            </button>
          </div>
        </div>

        <div className="p-4">
          {partnerTab === 'shop' ? (
            <form onSubmit={handleShopSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'hi' ? 'दुकान का नाम *' : 'Shop Name *'}
                </label>
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder={lang === 'hi' ? 'जैसे: शर्मा किराना स्टोर' : 'e.g., Sharma Kirana Store'}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'hi' ? 'मालिक का नाम *' : 'Owner Name *'}
                  </label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder={lang === 'hi' ? 'नाम लिखें' : 'Full name'}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'hi' ? 'फोन नंबर *' : 'Phone *'}
                  </label>
                  <input
                    type="tel"
                    maxLength={10}
                    value={shopPhone}
                    onChange={(e) => setShopPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="9876543210"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t('villageLabel', lang)}
                  </label>
                  <select
                    value={shopVillage}
                    onChange={(e) => setShopVillage(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-xs font-bold focus:outline-none focus:border-emerald-500"
                  >
                    {locations.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name[lang]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'hi' ? 'कैटेगरी' : 'Category'}
                  </label>
                  <select
                    value={shopCategory}
                    onChange={(e) => setShopCategory(e.target.value as CategoryId)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-xs font-bold focus:outline-none focus:border-emerald-500"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortName[lang]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'hi' ? 'दुकान का पता / बाज़ार' : 'Shop Address / Market'}
                </label>
                <input
                  type="text"
                  value={shopLandmark}
                  onChange={(e) => setShopLandmark(e.target.value)}
                  placeholder={lang === 'hi' ? 'मेन चौराहा, बस स्टैंड के पास' : 'Near Main Chauraha'}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
                />
              </div>

              {shopError && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 px-3 py-2 rounded-xl">
                  {shopError}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-md transition"
              >
                {t('submitApplication', lang)}
              </button>

              {shopRegistrations.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-500">
                    {lang === 'hi' ? 'रजिस्टर्ड दुकानें:' : 'Submitted Shop Registrations:'}
                  </p>
                  {shopRegistrations.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between text-xs bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="font-extrabold text-emerald-950 truncate">{s.shopName}</p>
                        <p className="text-[10px] text-emerald-700">
                          {getLocationById(s.villageId).name[lang]} • {s.phone}
                        </p>
                      </div>
                      <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {s.id}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={handleRiderSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t('fullName', lang)} *
                  </label>
                  <input
                    type="text"
                    value={riderName}
                    onChange={(e) => setRiderName(e.target.value)}
                    placeholder={lang === 'hi' ? 'आपका नाम' : 'Full name'}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'hi' ? 'फोन नंबर *' : 'Phone *'}
                  </label>
                  <input
                    type="tel"
                    maxLength={10}
                    value={riderPhone}
                    onChange={(e) => setRiderPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="9876543210"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t('villageLabel', lang)}
                </label>
                <select
                  value={riderVillage}
                  onChange={(e) => setRiderVillage(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold focus:outline-none focus:border-emerald-500"
                >
                  {locations.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name[lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {lang === 'hi' ? 'बाइक / साइकिल उपलब्धता' : 'Bike / Cycle Availability'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'bike', en: '🏍️ Motorcycle / Bike', hi: '🏍️ बाइक (मोटरसाइकिल)' },
                      { id: 'scooter', en: '🛵 Scooter / Activa', hi: '🛵 स्कूटर / एक्टिवा' },
                      { id: 'cycle', en: '🚲 Bicycle / Cycle', hi: '🚲 साइकिल' },
                      { id: 'erickshaw', en: '🛺 E-Rickshaw / Auto', hi: '🛺 ई-रिक्शा / ऑटो' },
                    ] as const
                  ).map((veh) => (
                    <button
                      key={veh.id}
                      type="button"
                      onClick={() => setRiderVehicle(veh.id)}
                      className={`p-2.5 rounded-xl border-2 text-left text-xs font-bold transition ${
                        riderVehicle === veh.id
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {veh[lang]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {lang === 'hi' ? 'काम का समय' : 'Preferred Work Shift'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRiderShift('full_time')}
                    className={`py-2 px-3 rounded-xl border-2 text-xs font-bold ${
                      riderShift === 'full_time'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {lang === 'hi' ? 'फुल-टाइम (सुबह-शाम)' : 'Full-Time (Daily)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRiderShift('part_time')}
                    className={`py-2 px-3 rounded-xl border-2 text-xs font-bold ${
                      riderShift === 'part_time'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {lang === 'hi' ? 'पार्ट-टाइम (4-5 घंटे)' : 'Part-Time (4-5 hrs)'}
                  </button>
                </div>
              </div>

              {riderError && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 px-3 py-2 rounded-xl">
                  {riderError}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-md transition"
              >
                {t('submitApplication', lang)}
              </button>

              {deliveryApplications.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-500">
                    {lang === 'hi' ? 'भेजे गए आवेदन:' : 'Submitted Rider Applications:'}
                  </p>
                  {deliveryApplications.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between text-xs bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="font-extrabold text-emerald-950 truncate">{r.fullName}</p>
                        <p className="text-[10px] text-emerald-700">
                          {getLocationById(r.villageId).name[lang]} • {r.vehicle.toUpperCase()} • {r.phone}
                        </p>
                      </div>
                      <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {r.id}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </form>
          )}
        </div>
      </section>
    </div>
  );
};
