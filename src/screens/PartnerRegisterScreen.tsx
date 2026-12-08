import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  Clock,
  Coffee,
  Loader2,
  Phone,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PartnerRegistrationType } from '../types';
import { isValidIndianPhone, sanitizePhone, sanitizeText } from '../utils/sanitize';

const VEHICLE_OPTIONS = ['Bike / Motorcycle', 'Scooter / Activa', 'Electric Scooter', 'Cycle'];

export const PartnerRegisterScreen: React.FC = () => {
  const {
    authUser,
    userProfile,
    partnerRegistrations,
    submitPartnerRegistration,
    openAccountVerification,
  } = useApp();

  const [partnerType, setPartnerType] = useState<PartnerRegistrationType>('shop_owner');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState(
    sanitizePhone(userProfile?.phone || authUser?.phone || '')
  );
  const [email, setEmail] = useState(authUser?.email || userProfile?.email || '');

  // Cafe Owner fields
  const [cafeName, setCafeName] = useState('');
  const [cafeAddress, setCafeAddress] = useState('');

  // Delivery Partner fields
  const [vehicleType, setVehicleType] = useState(VEHICLE_OPTIONS[0]);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [notes, setNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedOk, setSubmittedOk] = useState(false);

  const myRegistrations = useMemo(() => {
    const myPhone = sanitizePhone(userProfile?.phone || authUser?.phone || phone);
    return partnerRegistrations.filter((r) => {
      if (authUser?.id && r.userId === authUser.id) return true;
      if (myPhone.length === 10 && sanitizePhone(r.phone) === myPhone) return true;
      return false;
    });
  }, [partnerRegistrations, authUser?.id, authUser?.phone, userProfile?.phone, phone]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = sanitizeText(fullName, 80);
    const cleanPhone = sanitizePhone(phone);
    const cleanEmail = sanitizeText(email, 120).toLowerCase();

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!isValidIndianPhone(cleanPhone)) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    if (partnerType === 'shop_owner') {
      if (sanitizeText(cafeName, 100).length < 2) {
        setError('Please enter your Cafe / Restaurant name.');
        return;
      }
      if (sanitizeText(cafeAddress, 180).length < 4) {
        setError('Please enter your Cafe address / village.');
        return;
      }
    } else {
      if (sanitizeText(vehicleNumber, 30).length < 4) {
        setError('Please enter your Vehicle Registration Number (e.g., UK04 AB 1234).');
        return;
      }
    }

    setError('');
    setIsSubmitting(true);
    try {
      const res = await submitPartnerRegistration({
        partnerType,
        fullName: cleanName,
        phone: cleanPhone,
        email: cleanEmail || undefined,
        cafeName: partnerType === 'shop_owner' ? cafeName : undefined,
        cafeAddress: partnerType === 'shop_owner' ? cafeAddress : undefined,
        vehicleType: partnerType === 'delivery_partner' ? vehicleType : undefined,
        vehicleNumber: partnerType === 'delivery_partner' ? vehicleNumber : undefined,
        notes: notes || undefined,
      });

      if (!res.ok) {
        setError(res.errorMessage || 'Could not submit registration. Please try again.');
        return;
      }

      setSubmittedOk(true);
      setFullName('');
      setCafeName('');
      setCafeAddress('');
      setVehicleNumber('');
      setNotes('');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="px-4 pt-4 pb-28 space-y-5">
      <div>
        <Link
          to="/account"
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280] hover:text-[#111827] mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Account
        </Link>
        <h1 className="font-heading text-[20px] font-bold text-[#111827]">
          Partner with Asho
        </h1>
        <p className="text-[13px] text-[#6B7280] mt-1">
          Register as a Cafe Owner or Delivery Partner. New registrations stay{' '}
          <span className="font-semibold text-[#111827]">Pending</span> until approved by Admin.
        </p>
      </div>

      {/* Recommend Sign-In so Approval Auto-Activates Dashboard Access */}
      {!authUser && (
        <div className="rounded-2xl bg-[#FFF7ED] border border-orange-200 p-3.5 flex items-center justify-between gap-3">
          <div className="text-[12px] text-[#9A3412]">
            <p className="font-semibold">Tip: Sign in first for instant access</p>
            <p className="text-[11px] opacity-90">
              Signing in links your application to your account so dashboard access activates as soon as Admin approves.
            </p>
          </div>
          <button
            type="button"
            onClick={openAccountVerification}
            className="shrink-0 px-3 py-2 rounded-xl bg-[#EA580C] text-white text-[12px] font-semibold"
          >
            Sign In
          </button>
        </div>
      )}

      {/* Existing Application Status List */}
      {myRegistrations.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="font-heading text-[14px] font-bold text-[#111827]">
            Your Registration Status
          </h2>
          {myRegistrations.map((reg) => (
            <div
              key={reg.id}
              className="card-surface rounded-2xl p-3.5 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[13px] font-bold text-[#111827]">
                    {reg.partnerType === 'shop_owner'
                      ? reg.cafeName || 'Cafe Owner'
                      : `Delivery Partner (${reg.vehicleType || 'Vehicle'})`}
                  </span>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                      reg.status === 'approved'
                        ? 'bg-[#F0FDF4] text-[#15803D]'
                        : reg.status === 'rejected'
                        ? 'bg-[#FEF2F2] text-[#991B1B]'
                        : 'bg-[#FFF7ED] text-[#C2410C]'
                    }`}
                  >
                    {reg.status === 'approved' && <CheckCircle2 className="w-3 h-3" />}
                    {reg.status === 'rejected' && <XCircle className="w-3 h-3" />}
                    {reg.status === 'pending' && <Clock className="w-3 h-3" />}
                    {reg.status}
                  </span>
                </div>
                <p className="text-[11px] text-[#6B7280] mt-1">
                  {reg.fullName} • {reg.phone}
                </p>
                {reg.adminNote && (
                  <p className="text-[11px] text-[#111827] mt-1">Admin note: {reg.adminNote}</p>
                )}
              </div>

              {reg.status === 'approved' && (
                <Link
                  to={reg.partnerType === 'shop_owner' ? '/shop' : '/delivery'}
                  className="shrink-0 px-3 py-1.5 rounded-xl bg-[#15803D] text-white text-[11px] font-semibold"
                >
                  Open Panel →
                </Link>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Role Selector Tabs */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setPartnerType('shop_owner');
            setError('');
            setSubmittedOk(false);
          }}
          className={`p-3.5 rounded-2xl border text-left transition ${
            partnerType === 'shop_owner'
              ? 'border-[#EA580C] bg-[#FFF7ED]'
              : 'border-[#E8ECF0] bg-white hover:border-slate-300'
          }`}
        >
          <Coffee
            className={`w-5 h-5 mb-1.5 ${
              partnerType === 'shop_owner' ? 'text-[#EA580C]' : 'text-[#6B7280]'
            }`}
          />
          <p className="font-heading text-[13px] font-bold text-[#111827]">Cafe Owner</p>
          <p className="text-[11px] text-[#6B7280] mt-0.5">List your cafe & menu</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setPartnerType('delivery_partner');
            setError('');
            setSubmittedOk(false);
          }}
          className={`p-3.5 rounded-2xl border text-left transition ${
            partnerType === 'delivery_partner'
              ? 'border-[#15803D] bg-[#F0FDF4]'
              : 'border-[#E8ECF0] bg-white hover:border-slate-300'
          }`}
        >
          <Bike
            className={`w-5 h-5 mb-1.5 ${
              partnerType === 'delivery_partner' ? 'text-[#15803D]' : 'text-[#6B7280]'
            }`}
          />
          <p className="font-heading text-[13px] font-bold text-[#111827]">Delivery Partner</p>
          <p className="text-[11px] text-[#6B7280] mt-0.5">Deliver orders locally</p>
        </button>
      </div>

      {submittedOk && (
        <div className="rounded-2xl bg-[#F0FDF4] border border-green-200 p-4 flex items-start gap-3 text-[#15803D]">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-[12px]">
            <p className="font-bold text-[13px]">Registration Submitted (Pending Approval)</p>
            <p className="mt-0.5 leading-relaxed">
              Our Admin team will review your details shortly. Once approved, your dashboard access will be activated. For queries, call{' '}
              <a href="tel:7037313650" className="underline font-semibold">
                7037313650
              </a>
              .
            </p>
          </div>
        </div>
      )}

      {/* Registration Form */}
      <form onSubmit={(e) => void handleSubmit(e)} className="card-surface rounded-2xl p-5 space-y-3.5">
        <h2 className="font-heading text-[15px] font-bold text-[#111827]">
          {partnerType === 'shop_owner' ? 'Cafe Owner Details' : 'Delivery Partner Details'}
        </h2>

        <div>
          <label className="block text-[12px] font-medium text-[#6B7280] mb-1">Full Name *</label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
            className="w-full rounded-xl border border-[#E8ECF0] px-3.5 py-2.5 text-[13px] focus:outline-none focus:border-[#EA580C]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
              Mobile Number (10 digits) *
            </label>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
              placeholder="10-digit mobile"
              className="w-full rounded-xl border border-[#E8ECF0] px-3.5 py-2.5 text-[13px] tabular-nums focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
              Email (for Dashboard Sign-In)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="partner@example.com"
              className="w-full rounded-xl border border-[#E8ECF0] px-3.5 py-2.5 text-[13px] focus:outline-none focus:border-[#EA580C]"
            />
          </div>
        </div>

        {partnerType === 'shop_owner' ? (
          <>
            <div>
              <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
                Cafe / Restaurant Name *
              </label>
              <input
                type="text"
                required
                value={cafeName}
                onChange={(e) => setCafeName(e.target.value)}
                placeholder="e.g., Pahadi Chai & Snacks"
                className="w-full rounded-xl border border-[#E8ECF0] px-3.5 py-2.5 text-[13px] focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
                Cafe Full Address / Village *
              </label>
              <input
                type="text"
                required
                value={cafeAddress}
                onChange={(e) => setCafeAddress(e.target.value)}
                placeholder="Main Market, Awala Kot"
                className="w-full rounded-xl border border-[#E8ECF0] px-3.5 py-2.5 text-[13px] focus:outline-none focus:border-[#EA580C]"
              />
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
                Vehicle Type *
              </label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value)}
                className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2.5 text-[13px] font-medium focus:outline-none focus:border-[#15803D]"
              >
                {VEHICLE_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
                Vehicle Number *
              </label>
              <input
                type="text"
                required
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                placeholder="UK04 AB 1234"
                className="w-full rounded-xl border border-[#E8ECF0] px-3.5 py-2.5 text-[13px] uppercase focus:outline-none focus:border-[#15803D]"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
            Additional Notes (Optional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              partnerType === 'shop_owner'
                ? 'Opening hours, specialty items...'
                : 'Preferred villages / shift timings...'
            }
            className="w-full rounded-xl border border-[#E8ECF0] px-3.5 py-2.5 text-[13px] focus:outline-none focus:border-[#EA580C]"
          />
        </div>

        {error && (
          <p className="text-[12px] font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-xl">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className={`w-full py-3 rounded-xl text-white font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition disabled:opacity-60 ${
            partnerType === 'shop_owner'
              ? 'bg-[#EA580C] hover:bg-[#C2410C]'
              : 'bg-[#15803D] hover:bg-[#166534]'
          }`}
        >
          {isSubmitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ShieldCheck className="w-4 h-4" />
          )}
          <span>
            {isSubmitting ? 'Submitting...' : 'Submit for Admin Approval'}
          </span>
        </button>

        <div className="pt-2 border-t border-[#E8ECF0] flex items-center justify-between text-[11px] text-[#6B7280]">
          <span>Need onboarding help?</span>
          <a
            href="tel:7037313650"
            className="inline-flex items-center gap-1 font-semibold text-[#15803D]"
          >
            <Phone className="w-3 h-3" />
            Call 7037313650
          </a>
        </div>
      </form>
    </div>
  );
};
