import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  MapPin,
  PackagePlus,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { uploadCustomOrderImage } from '../lib/supabaseService';
import { CustomOrder, CustomOrderStatus } from '../types';
import {
  isValidIndianPhone,
  sanitizePhone,
  sanitizeText,
  validateMenuImageFile,
} from '../utils/sanitize';

interface KuchBhiMangwaoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const QUICK_PRESETS = [
  { label: 'Medicines 💊', pickup: 'Main Market Medical Store' },
  { label: 'Groceries 🧺', pickup: 'Local Kirana / Grocery Shop' },
  { label: 'Dairy & Fruits 🥛', pickup: 'Local Dairy / Sabzi Mandi' },
  { label: 'Parcel / Item 📦', pickup: 'Main Market Pickup Point' },
];

const CUSTOM_STATUS_BADGE: Record<CustomOrderStatus, { label: string; cls: string }> = {
  pending: { label: 'Pending Review', cls: 'bg-[#FFF7ED] text-[#C2410C]' },
  confirmed: { label: 'Fee Confirmed', cls: 'bg-blue-50 text-blue-700' },
  assigned: { label: 'Rider Assigned', cls: 'bg-indigo-50 text-indigo-700' },
  picked_up: { label: 'Picked Up', cls: 'bg-purple-50 text-purple-700' },
  delivered: { label: 'Delivered', cls: 'bg-[#F0FDF4] text-[#15803D]' },
  cancelled: { label: 'Cancelled', cls: 'bg-[#FEF2F2] text-[#991B1B]' },
};

export const KuchBhiMangwaoModal: React.FC<KuchBhiMangwaoModalProps> = ({ isOpen, onClose }) => {
  const {
    lang,
    currentVillage,
    savedCustomer,
    userAddresses,
    customOrders,
    submitCustomOrder,
    updateSavedCustomerProfile,
  } = useApp();

  const fileRef = useRef<HTMLInputElement>(null);

  const [itemDescription, setItemDescription] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerName, setCustomerName] = useState(savedCustomer.name);
  const [customerPhone, setCustomerPhone] = useState(savedCustomer.phone);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<CustomOrder | null>(null);

  // Pre-fill delivery address & customer info whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setCustomerName((prev) => prev || savedCustomer.name);
    setCustomerPhone((prev) => prev || savedCustomer.phone);
    setDeliveryAddress((prev) => {
      if (prev.trim()) return prev;
      const defaultAddr = userAddresses.find((a) => a.isDefault) ?? userAddresses[0];
      if (defaultAddr) {
        return `${defaultAddr.landmark}, ${defaultAddr.villageName}`;
      }
      if (savedCustomer.landmark) {
        return `${savedCustomer.landmark}, ${currentVillage.name.en}`;
      }
      return currentVillage.name.en;
    });
  }, [isOpen, savedCustomer.name, savedCustomer.phone, savedCustomer.landmark, userAddresses, currentVillage.name.en]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateMenuImageFile(file);
    if (!check.valid) {
      setError(check.error || 'Only JPG, PNG, or WEBP photos up to 2 MB are allowed.');
      setPhotoFile(null);
      e.target.value = '';
      return;
    }
    setError('');
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanDesc = sanitizeText(itemDescription, 600);
    const cleanPickup = sanitizeText(pickupLocation, 140);
    const cleanAddr = sanitizeText(deliveryAddress, 220);
    const cleanName = sanitizeText(customerName, 80);
    const cleanPhone = sanitizePhone(customerPhone);

    if (cleanDesc.length < 3) {
      setError(
        lang === 'hi'
          ? 'कृपया बताएं कि आपको क्या मँगवाना है।'
          : 'Please type what items you need.'
      );
      return;
    }
    if (cleanPickup.length < 2) {
      setError(
        lang === 'hi'
          ? 'कृपया दुकान या पिकअप लोकेशन लिखें।'
          : 'Please enter a pickup shop or market location.'
      );
      return;
    }
    if (cleanAddr.length < 3) {
      setError(
        lang === 'hi'
          ? 'कृपया अपना डिलीवरी पता लिखें।'
          : 'Please enter your delivery address.'
      );
      return;
    }
    if (!isValidIndianPhone(cleanPhone)) {
      setError(
        lang === 'hi'
          ? 'सही 10-अंकीय मोबाइल नंबर दर्ज करें।'
          : 'Please enter a valid 10-digit mobile number.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      let uploadedImageUrl: string | null = null;
      if (photoFile) {
        const up = await uploadCustomOrderImage(photoFile);
        if (!up.publicUrl) {
          setError(up.errorMessage || 'Photo upload failed. Please retry or submit without photo.');
          return;
        }
        uploadedImageUrl = up.publicUrl;
      }

      updateSavedCustomerProfile({ name: cleanName || undefined, phone: cleanPhone });

      const res = await submitCustomOrder({
        customerName: cleanName || 'Customer',
        customerPhone: cleanPhone,
        pickupLocation: cleanPickup,
        itemDescription: cleanDesc,
        imageUrl: uploadedImageUrl,
        deliveryAddress: cleanAddr,
      });

      if (!res.ok) {
        setError(res.errorMessage || 'Unable to submit request right now.');
        return;
      }

      setSubmittedOrder(res.data ?? null);
      setItemDescription('');
      setPickupLocation('');
      setPhotoFile(null);
      setPhotoPreview('');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setSubmittedOrder(null);
    setError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111827]/55 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="w-full max-w-[460px] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-[#E8ECF0] max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E8ECF0] flex items-center justify-between gap-3 shrink-0 bg-[#FFF7ED]/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EA580C] text-white flex items-center justify-center shrink-0">
              <PackagePlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-heading text-[16px] font-bold text-[#111827] leading-tight">
                {lang === 'hi' ? 'कुछ भी मँगवाओ' : 'Kuch Bhi Mangwao'}
              </h2>
              <p className="text-[11px] text-[#6B7280] mt-0.5 truncate">
                {lang === 'hi'
                  ? 'दवाई, किराना या बाज़ार का कोई भी सामान'
                  : 'Medicines, groceries or local market pickup'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-white border border-[#E8ECF0] hover:bg-[#F5F7FA] text-[#111827] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {submittedOrder ? (
            <div className="space-y-4 py-2 text-center">
              <div className="w-12 h-12 rounded-2xl bg-[#F0FDF4] text-[#15803D] border border-green-200 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-heading text-[17px] font-bold text-[#111827]">
                  {lang === 'hi' ? 'रिक्वेस्ट मिल गई है!' : 'Request Sent Successfully!'}
                </h3>
                <p className="text-[12px] text-[#6B7280] mt-1 leading-relaxed">
                  {lang === 'hi'
                    ? 'अशो एडमिन जल्द ही डिलीवरी शुल्क बताकर डिलीवरी पार्टनर असाइन करेंगे।'
                    : 'Asho Admin has received your request and will set the delivery fee & assign a delivery partner shortly.'}
                </p>
              </div>
              <div className="rounded-xl bg-[#F5F7FA] border border-[#E8ECF0] p-3 text-left text-[12px] space-y-1">
                <p className="font-semibold text-[#111827]">
                  Pickup: <span className="font-normal text-[#374151]">{submittedOrder.pickupLocation}</span>
                </p>
                <p className="font-semibold text-[#111827]">
                  Items: <span className="font-normal text-[#374151]">{submittedOrder.itemDescription}</span>
                </p>
                <p className="font-semibold text-[#111827]">
                  Deliver to: <span className="font-normal text-[#374151]">{submittedOrder.deliveryAddress}</span>
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSubmittedOrder(null)}
                  className="py-2.5 rounded-xl border border-[#E8ECF0] hover:bg-[#F5F7FA] text-[#111827] text-[13px] font-semibold"
                >
                  New Request
                </button>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-[13px] font-semibold"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              {/* Quick Preset Chips */}
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setPickupLocation(preset.pickup)}
                    className="px-2.5 py-1 rounded-full bg-[#F5F7FA] hover:bg-[#FFF7ED] border border-[#E8ECF0] hover:border-orange-200 text-[11px] font-semibold text-[#374151] transition"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#111827] mb-1">
                  {lang === 'hi' ? 'क्या मँगवाना है? *' : 'What do you need? *'}
                </label>
                <textarea
                  required
                  rows={3}
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  placeholder={
                    lang === 'hi'
                      ? 'जैसे: Dolo 650 पत्ता, 1 किलो आटा, दूध का पैकेट...'
                      : 'e.g., Dolo 650 strip, 1 kg Atta, 1L Milk packet, ORS...'
                  }
                  className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C] resize-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#111827] mb-1">
                  {lang === 'hi' ? 'कहाँ से लाना है (दुकान / बाज़ार) *' : 'Pickup Shop / Location *'}
                </label>
                <input
                  type="text"
                  required
                  value={pickupLocation}
                  onChange={(e) => setPickupLocation(e.target.value)}
                  placeholder={
                    lang === 'hi'
                      ? 'जैसे: मेन मार्केट मेडिकल स्टोर / किराना दुकान'
                      : 'e.g., Main Market Medical Store / Any Kirana Shop'
                  }
                  className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2.5 text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
                />
              </div>

              {/* Optional List / Prescription Photo Upload */}
              <div>
                <label className="block text-[12px] font-semibold text-[#111827] mb-1">
                  {lang === 'hi'
                    ? 'लिस्ट या पर्चे की फोटो (वैकल्पिक)'
                    : 'Upload List / Prescription Photo (Optional)'}
                </label>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                {photoPreview ? (
                  <div className="relative rounded-xl overflow-hidden border border-[#E8ECF0] bg-[#F5F7FA]">
                    <img
                      src={photoPreview}
                      alt="List preview"
                      className="w-full h-32 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoFile(null);
                        setPhotoPreview('');
                        if (fileRef.current) fileRef.current.value = '';
                      }}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[#111827]/80 text-white flex items-center justify-center"
                      aria-label="Remove photo"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="w-full py-2.5 px-3 rounded-xl border border-dashed border-slate-300 bg-[#F5F7FA] hover:bg-[#FFF7ED] hover:border-[#EA580C] text-[#6B7280] hover:text-[#EA580C] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Camera className="w-4 h-4" />
                    <span>
                      {lang === 'hi'
                        ? 'कैमरा या गैलरी से फोटो चुनें (≤ 2 MB)'
                        : 'Upload Photo of List / Prescription (≤ 2 MB)'}
                    </span>
                  </button>
                )}
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#111827] mb-1">
                  {lang === 'hi' ? 'डिलीवरी पता *' : 'Delivery Address *'}
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-[#EA580C] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder={
                      lang === 'hi'
                        ? 'गाँव का नाम और नज़दीकी पहचान'
                        : 'Village name & house / landmark'
                    }
                    className="w-full rounded-xl border border-[#E8ECF0] pl-9 pr-3 py-2 text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    {lang === 'hi' ? 'आपका नाम' : 'Your Name'}
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full name"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px] focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    {lang === 'hi' ? 'मोबाइल नंबर *' : 'Phone Number *'}
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="10-digit phone"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px] tabular-nums focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              {error && (
                <p className="text-[12px] text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white text-[13px] font-bold inline-flex items-center justify-center gap-2 transition"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {isSubmitting
                    ? 'Submitting Request...'
                    : lang === 'hi'
                    ? 'रिक्वेस्ट भेजें'
                    : 'Submit Custom Request'}
                </span>
              </button>
            </form>
          )}

          {/* Customer's Recent Custom Requests (when signed in & rows exist) */}
          {customOrders.length > 0 && (
            <div className="pt-3 border-t border-[#E8ECF0] space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                {lang === 'hi' ? 'आपकी हालिया रिक्वेस्ट' : 'Your Recent Requests'} ({customOrders.length})
              </p>
              <div className="space-y-2 max-h-36 overflow-y-auto">
                {customOrders.slice(0, 3).map((req) => {
                  const badge = CUSTOM_STATUS_BADGE[req.status] ?? CUSTOM_STATUS_BADGE.pending;
                  return (
                    <div
                      key={req.id}
                      className="rounded-xl bg-[#F5F7FA] border border-[#E8ECF0] p-2.5 text-[11px] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#111827] truncate">
                          {req.pickupLocation}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-[#6B7280] line-clamp-1">{req.itemDescription}</p>
                      {req.estimatedFee != null && (
                        <p className="font-bold text-[#15803D] tabular-nums">
                          Estimated Delivery Fee: ₹{req.estimatedFee}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
