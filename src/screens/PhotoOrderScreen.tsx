import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  CloudUpload,
  FileImage,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { uploadPhotoOrderImage } from '../lib/supabaseService';
import { isSupabaseConfigured } from '../lib/supabase';
import { PaymentMode } from '../types';
import { t } from '../data/translations';
import { buildWhatsAppUrl, formatWhatsAppOrderSummary } from '../utils/whatsapp';

function createSampleParchiDataUrl(kind: 'kirana_parchi' | 'rx_prescription'): string {
  const isRx = kind === 'rx_prescription';
  const svg = isRx
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="300" viewBox="0 0 420 300">
        <rect width="420" height="300" rx="14" fill="#fffbeb" stroke="#e2e8f0" stroke-width="2"/>
        <rect width="420" height="58" rx="14" fill="#0f766e"/>
        <text x="20" y="28" fill="#ffffff" font-family="sans-serif" font-size="16" font-weight="bold">Dr. R. K. Verma (MBBS)</text>
        <text x="20" y="46" fill="#ccfbf1" font-family="sans-serif" font-size="11">Town Health Clinic • Reg. No. UP-44219</text>
        <text x="24" y="92" fill="#0f172a" font-family="serif" font-size="28" font-weight="bold">Rx</text>
        <text x="28" y="128" fill="#1e293b" font-family="monospace" font-size="15">1. Tab. Dolo 650mg — 1 strip (SOS)</text>
        <text x="28" y="160" fill="#1e293b" font-family="monospace" font-size="15">2. Electral ORS Powder — 3 sachets</text>
        <text x="28" y="192" fill="#1e293b" font-family="monospace" font-size="15">3. Syrup Benadryl 100ml — 1 bottle</text>
        <line x1="24" y1="230" x2="396" y2="230" stroke="#cbd5e1" stroke-dasharray="4 4"/>
        <text x="24" y="260" fill="#64748b" font-family="sans-serif" font-size="12">Sample Doctor Prescription • Urgent Delivery</text>
      </svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="300" viewBox="0 0 420 300">
        <rect width="420" height="300" rx="14" fill="#fefce8" stroke="#e5e7eb" stroke-width="2"/>
        <line x1="0" y1="54" x2="420" y2="54" stroke="#bae6fd" stroke-width="1.5"/>
        <line x1="0" y1="94" x2="420" y2="94" stroke="#bae6fd" stroke-width="1.5"/>
        <line x1="0" y1="134" x2="420" y2="134" stroke="#bae6fd" stroke-width="1.5"/>
        <line x1="0" y1="174" x2="420" y2="174" stroke="#bae6fd" stroke-width="1.5"/>
        <line x1="0" y1="214" x2="420" y2="214" stroke="#bae6fd" stroke-width="1.5"/>
        <line x1="0" y1="254" x2="420" y2="254" stroke="#bae6fd" stroke-width="1.5"/>
        <line x1="56" y1="0" x2="56" y2="300" stroke="#fda4af" stroke-width="1.5"/>
        <text x="72" y="38" fill="#0f172a" font-family="sans-serif" font-size="17" font-weight="bold">Ghar Ka Kirana List (Parchi)</text>
        <text x="72" y="84" fill="#1e3a8a" font-family="sans-serif" font-size="15">1. Aashirvaad Atta — 5 kg</text>
        <text x="72" y="124" fill="#1e3a8a" font-family="sans-serif" font-size="15">2. Sarso Tel (Fortune) — 1 Ltr</text>
        <text x="72" y="164" fill="#1e3a8a" font-family="sans-serif" font-size="15">3. Cheeni (Sugar) — 2 kg</text>
        <text x="72" y="204" fill="#1e3a8a" font-family="sans-serif" font-size="15">4. Arhar Dal — 1 kg + Tata Salt</text>
        <text x="72" y="244" fill="#1e3a8a" font-family="sans-serif" font-size="15">5. Parle-G bada pack + Chai patti</text>
      </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const PhotoOrderScreen: React.FC = () => {
  const {
    lang,
    locations,
    getMappedStoreFor,
    getDistanceForStore,
    selectedVillageId,
    savedCustomer,
    placePhotoOrder,
    isSubmittingOrder,
    showToast,
    isPhoneVerified,
    needsOtpForOrder,
    requestTwoStepVerification,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [orderKind, setOrderKind] = useState<'kirana_parchi' | 'rx_prescription'>('kirana_parchi');
  const [villageId, setVillageId] = useState<string>(selectedVillageId);

  useEffect(() => {
    setVillageId(selectedVillageId);
  }, [selectedVillageId]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [isUploadingImage, setIsUploadingImage] = useState<boolean>(false);

  const [customerName, setCustomerName] = useState<string>(savedCustomer.name);
  const [customerPhone, setCustomerPhone] = useState<string>(savedCustomer.phone);
  const [landmark, setLandmark] = useState<string>(savedCustomer.landmark);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cod');
  const [error, setError] = useState<string>('');

  const mappedStore = getMappedStoreFor(
    villageId,
    orderKind === 'rx_prescription' ? 'medicines' : 'kirana'
  );
  const distance = getDistanceForStore(mappedStore, villageId);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError(lang === 'hi' ? 'कृपया केवल फोटो (JPG/PNG) चुनें।' : 'Please upload an image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedFile(file);
      setImageDataUrl(String(reader.result || ''));
      setFileName(file.name);
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const handleUseSample = () => {
    const dataUrl = createSampleParchiDataUrl(orderKind);
    const sampleName =
      orderKind === 'rx_prescription' ? 'doctor-prescription-sample.svg' : 'kirana-parchi-sample.svg';
    const rawSvg = decodeURIComponent(dataUrl.split(',')[1] ?? '');
    const sampleFile = new File([rawSvg], sampleName, { type: 'image/svg+xml' });

    setSelectedFile(sampleFile);
    setImageDataUrl(dataUrl);
    setFileName(sampleName);
    setError('');
    showToast(
      lang === 'hi' ? 'सैंपल पर्ची फोटो लग गई!' : 'Sample parchi image attached for demo!'
    );
  };

  const finalizePhotoOrder = async (openWhatsAppAfter: boolean) => {
    let publicImageUrl: string | undefined;
    let storagePath: string | undefined;

    if (selectedFile && isSupabaseConfigured) {
      setIsUploadingImage(true);
      try {
        const uploaded = await uploadPhotoOrderImage(selectedFile, fileName, villageId);
        if (uploaded.uploadedToStorage && uploaded.publicUrl) {
          publicImageUrl = uploaded.publicUrl;
          storagePath = uploaded.storagePath ?? undefined;
        } else if (uploaded.errorMessage) {
          showToast(
            lang === 'hi'
              ? 'क्लाउड स्टोरेज अपलोड विफल — ऑर्डर लोकल प्रीव्यू के साथ सेव हो रहा है।'
              : `Storage upload skipped (${uploaded.errorMessage}) — saving order anyway.`
          );
        }
      } finally {
        setIsUploadingImage(false);
      }
    }

    const order = await placePhotoOrder({
      orderKind,
      imageDataUrl,
      publicImageUrl,
      storagePath,
      fileName,
      note: note.trim(),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      villageId,
      landmark: landmark.trim(),
      paymentMode,
    });

    if (openWhatsAppAfter) {
      const summary = formatWhatsAppOrderSummary(order, lang);
      const url = buildWhatsAppUrl(mappedStore.whatsapp, summary);
      window.open(url, '_blank', 'noopener,noreferrer');
    }

    setSelectedFile(null);
    setImageDataUrl('');
    setFileName('');
    setNote('');
  };

  const isProcessing = isUploadingImage || isSubmittingOrder;

  const validateAndSubmit = (openWhatsAppAfter: boolean) => {
    if (isProcessing) return;
    if (!imageDataUrl) {
      setError(
        lang === 'hi'
          ? 'कृपया पहले पर्ची या पर्चे की फोटो अपलोड करें।'
          : 'Please capture or upload a photo of your list / prescription first.'
      );
      return;
    }
    if (!customerName.trim()) {
      setError(lang === 'hi' ? 'कृपया अपना नाम लिखें।' : 'Please enter your name.');
      return;
    }
    if (!/^\d{10}$/.test(customerPhone.trim())) {
      setError(
        lang === 'hi'
          ? 'कृपया सही 10 अंकों का मोबाइल नंबर डालें।'
          : 'Please enter a valid 10-digit mobile number.'
      );
      return;
    }
    if (!landmark.trim()) {
      setError(
        lang === 'hi'
          ? 'कृपया घर / गली या नज़दीकी पहचान लिखें।'
          : 'Please enter your house / landmark address.'
      );
      return;
    }

    setError('');
    if (needsOtpForOrder(customerPhone.trim())) {
      requestTwoStepVerification({
        phone: customerPhone.trim(),
        purpose: 'photo_order',
        onSuccess: () => {
          void finalizePhotoOrder(openWhatsAppAfter);
        },
      });
      return;
    }

    void finalizePhotoOrder(openWhatsAppAfter);
  };

  return (
    <div className="px-3.5 pt-3 pb-28 space-y-4">
      {/* Header Card */}
      <div className="rounded-3xl bg-gradient-to-r from-amber-500 to-orange-500 text-white p-4 shadow-md">
        <div className="inline-flex items-center gap-1.5 bg-black/15 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide">
          <Camera className="w-3 h-3" />
          <span>{lang === 'hi' ? 'टाइप करने की ज़रूरत नहीं' : 'NO TYPING NEEDED'}</span>
        </div>
        <h1 className="text-lg font-extrabold mt-1.5">{t('photoBannerTitle', lang)}</h1>
        <p className="text-xs text-amber-50 mt-0.5 leading-relaxed">
          {lang === 'hi'
            ? 'फोटो खींचें और भेजें — दुकानदार बिल बनाकर WhatsApp/कॉल पर कन्फर्म करेगा।'
            : 'Snap a photo & send — our mapped local store confirms your bill & dispatches immediately.'}
        </p>
      </div>

      {/* Type Switcher */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setOrderKind('kirana_parchi')}
          className={`p-3 rounded-2xl border-2 text-left transition ${
            orderKind === 'kirana_parchi'
              ? 'border-emerald-600 bg-emerald-50 shadow-xs'
              : 'border-slate-200 bg-white'
          }`}
        >
          <span className="text-xl">📝</span>
          <p className="text-xs font-extrabold text-slate-900 mt-1">
            {lang === 'hi' ? 'किराना पर्ची' : 'Kirana Parchi'}
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            {lang === 'hi' ? 'राशन व घर के सामान की लिस्ट' : 'Handwritten grocery list'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setOrderKind('rx_prescription')}
          className={`p-3 rounded-2xl border-2 text-left transition relative ${
            orderKind === 'rx_prescription'
              ? 'border-rose-600 bg-rose-50 shadow-xs'
              : 'border-slate-200 bg-white'
          }`}
        >
          <span className="absolute top-2 right-2 text-[9px] font-extrabold bg-rose-600 text-white px-1.5 py-0.5 rounded-full">
            {lang === 'hi' ? 'तुरंत' : 'URGENT'}
          </span>
          <span className="text-xl">🩺</span>
          <p className="text-xs font-extrabold text-slate-900 mt-1">
            {lang === 'hi' ? 'दवाई का पर्चा (Rx)' : 'Doctor Prescription'}
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            {lang === 'hi' ? '15–20 मिनट में इमरजेंसी डिलीवरी' : '15–20 min priority dispatch'}
          </p>
        </button>
      </div>

      {/* Mapped Store Auto-Routing Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 flex items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              orderKind === 'rx_prescription'
                ? 'bg-rose-100 text-rose-700'
                : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            <Store className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold text-slate-500 uppercase">
              {lang === 'hi' ? 'आपकी फोटो इस नज़दीकी दुकान पर जाएगी' : 'AUTO-ROUTED TO NEAREST STORE'}
            </p>
            <p className="text-xs font-extrabold text-slate-900 truncate">
              {mappedStore.name[lang]}
            </p>
            <p className="text-[10px] text-slate-500 truncate">
              {distance} {t('away', lang)} • {mappedStore.address[lang]}
            </p>
          </div>
        </div>
        <span className="shrink-0 text-[10px] font-extrabold bg-emerald-50 text-emerald-700 px-2 py-1 rounded-full inline-flex items-center gap-1">
          <Clock className="w-2.5 h-2.5" />
          {mappedStore.etaMins}
        </span>
      </div>

      {/* Upload / Camera Zone */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />

        {!imageDataUrl ? (
          <div className="border-2 border-dashed border-emerald-300 bg-emerald-50/40 rounded-2xl p-5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-2.5">
              <Upload className="w-6 h-6" />
            </div>
            <p className="text-sm font-extrabold text-slate-900">
              {orderKind === 'rx_prescription'
                ? lang === 'hi'
                  ? 'डॉक्टर के पर्चे की फोटो खींचें या चुनें'
                  : 'Capture or Upload Prescription Photo'
                : lang === 'hi'
                ? 'किराना पर्ची की फोटो खींचें या चुनें'
                : 'Capture or Upload Parchi Photo'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {lang === 'hi' ? 'साफ़ रोशनी में खींची गई फोटो अपलोड करें' : 'JPG, PNG supported • Direct phone camera'}
            </p>

            <div className="mt-4 flex flex-col sm:flex-row gap-2 justify-center">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm transition"
              >
                <Camera className="w-4 h-4" />
                <span>{lang === 'hi' ? 'कैमरा / गैलरी खोलें' : 'Take Photo / Choose File'}</span>
              </button>
              <button
                type="button"
                onClick={handleUseSample}
                className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 hover:border-emerald-400 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>{lang === 'hi' ? 'डेमो पर्ची आज़माएँ' : 'Try Sample Photo'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
              <img
                src={imageDataUrl}
                alt="Uploaded parchi preview"
                className="w-full max-h-56 object-contain mx-auto"
              />
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  setImageDataUrl('');
                  setFileName('');
                }}
                className="absolute top-2.5 right-2.5 px-2.5 py-1.5 rounded-xl bg-slate-900/80 text-white text-[11px] font-bold inline-flex items-center gap-1 hover:bg-rose-600 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'हटाएँ' : 'Remove'}</span>
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <FileImage className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{fileName}</span>
            </div>
          </div>
        )}

        {/* Optional Note */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {lang === 'hi' ? 'अतिरिक्त निर्देश (वैकल्पिक)' : 'Extra Note for Store (Optional)'}
          </label>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              orderKind === 'rx_prescription'
                ? lang === 'hi'
                  ? 'जैसे: जेनेरिक दवाई चलेगी, कृपया कॉल करके दाम बता दें...'
                  : 'e.g., Send 1 strip only, call if any medicine is out of stock...'
                : lang === 'hi'
                ? 'जैसे: 1 किलो चीनी भी रख देना, खुला आटा नहीं पैकेट वाला...'
                : 'e.g., Also include 1L Amul milk, prefer sealed packets...'
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Delivery Details Form */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">{t('deliveryDetails', lang)}</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {t('fullName', lang)} *
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'hi' ? 'जैसे: रमेश कुमार' : 'e.g., Ramesh Kumar'}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-slate-700">
                {t('phoneLabel', lang)} *
              </label>
              {isPhoneVerified(customerPhone) ? (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full">
                  <ShieldCheck className="w-3 h-3" />
                  {lang === 'hi' ? 'वेरिफाइड' : 'Verified'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-full">
                  <ShieldCheck className="w-3 h-3" />
                  {lang === 'hi' ? '2-स्टेप OTP' : '2-Step OTP'}
                </span>
              )}
            </div>
            <input
              type="tel"
              maxLength={10}
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ''))}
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
            value={villageId}
            onChange={(e) => setVillageId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-800 focus:outline-none focus:border-emerald-500"
          >
            {locations.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name[lang]} ({v.etaRange})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {t('landmarkLabel', lang)} *
          </label>
          <input
            type="text"
            value={landmark}
            onChange={(e) => setLandmark(e.target.value)}
            placeholder={
              lang === 'hi' ? 'जैसे: शिव मंदिर के पास, मुख्य गली' : 'e.g., Near Shiv Mandir, Main Gali'
            }
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
          />
        </div>

        {/* Payment Mode */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            {t('paymentMode', lang)}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(['cod', 'upi'] as PaymentMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPaymentMode(mode)}
                className={`p-2.5 rounded-xl border-2 text-left transition ${
                  paymentMode === mode
                    ? 'border-emerald-600 bg-emerald-50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <p className="text-xs font-extrabold text-slate-900">
                  {mode === 'cod' ? t('codTitle', lang) : t('upiTitle', lang)}
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  {mode === 'cod' ? t('codDesc', lang) : t('upiDesc', lang)}
                </p>
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
            {error}
          </p>
        )}

        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => validateAndSubmit(false)}
            className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 active:scale-[0.99] text-white font-extrabold text-sm shadow-lg shadow-emerald-600/20 inline-flex items-center justify-center gap-2 transition"
          >
            {isProcessing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CloudUpload className="w-4 h-4" />
            )}
            <span>
              {isUploadingImage
                ? lang === 'hi'
                  ? 'फोटो क्लाउड पर अपलोड हो रही है...'
                  : 'Uploading photo to cloud...'
                : isSubmittingOrder
                ? lang === 'hi'
                  ? 'ऑर्डर सेव हो रहा है...'
                  : 'Saving order...'
                : lang === 'hi'
                ? 'पर्ची ऑर्डर भेजें'
                : 'Submit Photo Order'}
            </span>
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => validateAndSubmit(true)}
            className="w-full py-3 rounded-2xl bg-[#25D366] hover:bg-[#1ebe5b] disabled:opacity-60 active:scale-[0.99] text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-md transition"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{t('whatsappDispatchBtn', lang)}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
