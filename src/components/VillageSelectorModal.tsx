import React, { useEffect, useMemo, useState } from 'react';
import { Check, Clock, Coffee, MapPin, Navigation, Search, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../data/translations';

export const VillageSelectorModal: React.FC = () => {
  const {
    lang,
    locations,
    defaultLocationId,
    activeCafeStore,
    selectedVillageId,
    selectVillage,
    isVillageModalOpen,
    setVillageModalOpen,
  } = useApp();

  const [previewVillageId, setPreviewVillageId] = useState<string>(selectedVillageId);
  const [areaSearch, setAreaSearch] = useState<string>('');

  useEffect(() => {
    if (isVillageModalOpen) {
      setPreviewVillageId(selectedVillageId);
      setAreaSearch('');
    }
  }, [isVillageModalOpen, selectedVillageId]);

  const filteredLocations = useMemo(() => {
    const q = areaSearch.trim().toLowerCase();
    if (!q) return locations;
    return locations.filter(
      (v) =>
        v.name.en.toLowerCase().includes(q) ||
        v.name.hi.toLowerCase().includes(q) ||
        v.areaTag.en.toLowerCase().includes(q) ||
        v.areaTag.hi.toLowerCase().includes(q)
    );
  }, [areaSearch, locations]);

  if (!isVillageModalOpen) return null;

  const selectedObj = locations.find((v) => v.id === previewVillageId) ?? locations[0];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-[460px] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-green-600 px-5 pt-5 pb-4 text-white relative shrink-0">
          <button
            type="button"
            onClick={() => setVillageModalOpen(false)}
            aria-label="Close village selector"
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="inline-flex items-center gap-1.5 bg-white/15 px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-wide mb-2">
            <Navigation className="w-3 h-3" />
            {lang === 'hi'
              ? `${locations.length} गाँवों में Asho कैफ़े डिलीवरी`
              : `${locations.length} SERVICE AREAS • ASHO CAFE DELIVERY`}
          </div>
          <h2 className="text-xl font-extrabold leading-tight">
            {t('selectVillageTitle', lang)}
          </h2>
          <p className="text-emerald-50 text-xs mt-1 leading-relaxed">
            {lang === 'hi'
              ? 'अपना गाँव चुनें ताकि हम सटीक डिलीवरी समय और शुल्क दिखा सकें।'
              : 'Pick your village to see exact delivery time and fee from Asho Cafe.'}
          </p>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-3.5">
          {/* Quick Select Dropdown */}
          <div>
            <label
              htmlFor="village-dropdown"
              className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5"
            >
              {lang === 'hi'
                ? 'अपना गाँव चुनें (13 क्षेत्र)'
                : 'Quick Select Dropdown (13 Service Areas)'}
            </label>
            <select
              id="village-dropdown"
              value={previewVillageId}
              onChange={(e) => setPreviewVillageId(e.target.value)}
              className="w-full rounded-xl border-2 border-emerald-500 bg-emerald-50/40 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {locations.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name[lang]}
                  {v.id === defaultLocationId
                    ? lang === 'hi'
                      ? ' (डिफ़ॉल्ट)'
                      : ' (Default)'
                    : ''}{' '}
                  — {v.etaRange}
                </option>
              ))}
            </select>
          </div>

          {/* Search Filter */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={areaSearch}
              onChange={(e) => setAreaSearch(e.target.value)}
              placeholder={
                lang === 'hi'
                  ? 'गाँव खोजें (अवला कोट, पाण्डे गाँव, तालिया...)'
                  : 'Search village (Awala Kot, Pandey Gaon, Taliya...)'
              }
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-emerald-500"
            />
            {areaSearch && (
              <button
                type="button"
                onClick={() => setAreaSearch('')}
                aria-label="Clear village search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Scrollable 13 Villages Grid */}
          <div className="grid grid-cols-2 gap-2 max-h-[220px] overflow-y-auto pr-1">
            {filteredLocations.map((v) => {
              const active = v.id === previewVillageId;
              const isDefault = v.id === defaultLocationId;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setPreviewVillageId(v.id)}
                  className={`text-left p-2.5 rounded-2xl border-2 transition-all ${active
                    ? 'border-emerald-600 bg-emerald-50 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-bold text-xs text-slate-900 leading-snug">
                      {v.name[lang]}
                    </span>
                    {active && (
                      <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1 mt-1.5">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                      <Clock className="w-2.5 h-2.5" />
                      {v.etaRange}
                    </span>
                    {isDefault && (
                      <span className="text-[9px] font-extrabold uppercase bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-full">
                        {lang === 'hi' ? 'डिफ़ॉल्ट' : 'Default'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Cafe Info Strip */}
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                <Coffee className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-900 truncate">
                  {activeCafeStore.name[lang]}
                </p>
                <p className="text-[10px] text-slate-600 truncate">
                  {activeCafeStore.address[lang]} • Delivery ₹{selectedObj.deliveryFee} (Free ₹
                  {selectedObj.freeDeliveryAbove}+)
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${activeCafeStore.isOpen
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-rose-100 text-rose-700'
                }`}
            >
              {activeCafeStore.isOpen ? 'OPEN' : 'CLOSED'}
            </span>
          </div>
        </div>

        {/* Confirm CTA */}
        <div className="p-4 border-t border-slate-100 bg-white shrink-0">
          <button
            type="button"
            onClick={() => selectVillage(previewVillageId)}
            className="w-full py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-extrabold text-sm shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition"
          >
            <MapPin className="w-4 h-4" />
            <span>
              {lang === 'hi'
                ? `${selectedObj.name.hi} चुनें`
                : `Confirm ${selectedObj.name.en} & Order`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
