import React, { useEffect, useMemo, useState } from 'react';
import { Check, Clock, MapPin, Search, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../data/translations';

export const VillageSelectorModal: React.FC = () => {
  const {
    lang,
    locations,
    defaultLocationId,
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
        v.areaTag.en.toLowerCase().includes(q)
    );
  }, [areaSearch, locations]);

  if (!isVillageModalOpen) return null;

  const selectedObj = locations.find((v) => v.id === previewVillageId) ?? locations[0];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111827]/50 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="w-full max-w-[460px] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-[#E8ECF0] overflow-hidden max-h-[90vh] flex flex-col">
        {/* Clean White Header */}
        <div className="px-5 pt-5 pb-4 border-b border-[#E8ECF0] flex items-start justify-between gap-3 shrink-0">
          <div>
            <p className="text-[11px] font-semibold text-[#EA580C] uppercase tracking-wide">
              {locations.length} {lang === 'hi' ? 'सेवा क्षेत्र' : 'Service Areas'}
            </p>
            <h2 className="font-heading text-[18px] font-bold text-[#111827] mt-0.5">
              {t('selectVillageTitle', lang)}
            </h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5">
              {lang === 'hi'
                ? 'डिलीवरी समय और शुल्क देखने के लिए अपना गाँव चुनें।'
                : 'Choose your village for accurate delivery time and fee.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setVillageModalOpen(false)}
            aria-label="Close location selector"
            className="w-8 h-8 rounded-full bg-[#F5F7FA] hover:bg-slate-200 text-[#111827] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-3.5">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={areaSearch}
              onChange={(e) => setAreaSearch(e.target.value)}
              placeholder={
                lang === 'hi'
                  ? 'गाँव खोजें (अवला कोट, पाण्डे गाँव...)'
                  : 'Search village (Awala Kot, Pandey Gaon...)'
              }
              className="w-full pl-10 pr-8 py-2.5 rounded-full border border-[#E8ECF0] bg-[#F5F7FA] text-[13px] text-[#111827] placeholder:text-[#6B7280] focus:bg-white focus:outline-none focus:border-[#EA580C]"
            />
            {areaSearch && (
              <button
                type="button"
                onClick={() => setAreaSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-200 text-[#111827] flex items-center justify-center"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Native Quick Select Dropdown */}
          <select
            aria-label="Choose village dropdown"
            value={previewVillageId}
            onChange={(e) => setPreviewVillageId(e.target.value)}
            className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#111827] focus:outline-none focus:border-[#EA580C]"
          >
            {locations.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name[lang]}
                {v.id === defaultLocationId ? ' (Default)' : ''} — {v.etaRange}
              </option>
            ))}
          </select>

          {/* Clean Scrollable Grid */}
          <div className="grid grid-cols-2 gap-2 max-h-[240px] overflow-y-auto pr-0.5">
            {filteredLocations.map((v) => {
              const active = v.id === previewVillageId;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setPreviewVillageId(v.id)}
                  className={`text-left p-3 rounded-xl border transition ${
                    active
                      ? 'border-[#EA580C] bg-[#FFF7ED]'
                      : 'border-[#E8ECF0] bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-heading font-bold text-[13px] text-[#111827] leading-snug">
                      {v.name[lang]}
                    </span>
                    {active && (
                      <span className="w-4 h-4 rounded-full bg-[#EA580C] text-white flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1 mt-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-medium text-[#15803D]">
                      <Clock className="w-3 h-3" />
                      {v.etaRange}
                    </span>
                    <span className="text-[#6B7280] tabular-nums">₹{v.deliveryFee}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Confirm CTA */}
        <div className="p-4 border-t border-[#E8ECF0] bg-white shrink-0">
          <button
            type="button"
            onClick={() => selectVillage(previewVillageId)}
            className="w-full py-3 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-[14px] flex items-center justify-center gap-2 transition"
          >
            <MapPin className="w-4 h-4" />
            <span>
              {lang === 'hi'
                ? `${selectedObj.name.hi} चुनें`
                : `Confirm ${selectedObj.name.en}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
