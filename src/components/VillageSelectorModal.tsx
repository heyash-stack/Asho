import React, { useEffect, useMemo, useState } from 'react';
import { Check, Clock, MapPin, Navigation, Search, Store, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_LOCATION_ID,
  getMappedStoresForVillage,
  LOCATIONS,
} from '../data/locations';
import { t } from '../data/translations';

export const VillageSelectorModal: React.FC = () => {
  const {
    lang,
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
    if (!q) return LOCATIONS;
    return LOCATIONS.filter(
      (v) =>
        v.name.en.toLowerCase().includes(q) ||
        v.name.hi.toLowerCase().includes(q) ||
        v.areaTag.en.toLowerCase().includes(q) ||
        v.areaTag.hi.toLowerCase().includes(q)
    );
  }, [areaSearch]);

  if (!isVillageModalOpen) return null;

  const previewStores = getMappedStoresForVillage(previewVillageId);
  const selectedObj = LOCATIONS.find((v) => v.id === previewVillageId) ?? LOCATIONS[0];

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
              ? `${LOCATIONS.length} सेवा क्षेत्रों में तेज़ डिलीवरी`
              : `${LOCATIONS.length} SERVICE AREAS • SMART STORE ROUTING`}
          </div>
          <h2 className="text-xl font-extrabold leading-tight">
            {t('selectVillageTitle', lang)}
          </h2>
          <p className="text-emerald-50 text-xs mt-1 leading-relaxed">
            {t('selectVillageSubtitle', lang)}
          </p>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-3.5">
          {/* Quick Native Dropdown for all 13 Areas */}
          <div>
            <label
              htmlFor="village-dropdown"
              className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5"
            >
              {lang === 'hi'
                ? 'अपना गाँव / इलाका चुनें (13 क्षेत्र)'
                : 'Quick Select Dropdown (13 Service Areas)'}
            </label>
            <select
              id="village-dropdown"
              value={previewVillageId}
              onChange={(e) => setPreviewVillageId(e.target.value)}
              className="w-full rounded-xl border-2 border-emerald-500 bg-emerald-50/40 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {LOCATIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name[lang]}
                  {v.id === DEFAULT_LOCATION_ID
                    ? lang === 'hi'
                      ? ' (डिफ़ॉल्ट)'
                      : ' (Default)'
                    : ''}{' '}
                  — {v.etaRange}
                </option>
              ))}
            </select>
          </div>

          {/* Search Filter for 13 Villages */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={areaSearch}
              onChange={(e) => setAreaSearch(e.target.value)}
              placeholder={
                lang === 'hi'
                  ? 'गाँव खोजें (जैसे: अवला कोट, पाण्डे गाँव, तालिया...)'
                  : 'Search village (e.g., Awala Kot, Pandey Gaon, Taliya...)'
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

          {/* Cleanly Scrollable Village Grid */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1.5 px-0.5">
              <span>
                {lang === 'hi'
                  ? `${filteredLocations.length} / ${LOCATIONS.length} गाँव`
                  : `Showing ${filteredLocations.length} of ${LOCATIONS.length} areas`}
              </span>
              <span className="text-emerald-700">
                {lang === 'hi' ? 'नीचे स्क्रॉल करें ↕' : 'Scroll to browse ↕'}
              </span>
            </div>

            {filteredLocations.length > 0 ? (
              <div className="grid grid-cols-2 gap-2 max-h-[210px] overflow-y-auto pr-1">
                {filteredLocations.map((v) => {
                  const active = v.id === previewVillageId;
                  const isDefault = v.id === DEFAULT_LOCATION_ID;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setPreviewVillageId(v.id)}
                      className={`text-left p-2.5 rounded-2xl border-2 transition-all ${
                        active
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
            ) : (
              <div className="text-center py-6 bg-slate-50 rounded-2xl border border-slate-200 text-xs font-semibold text-slate-500">
                {lang === 'hi'
                  ? 'कोई मिलता-जुलता गाँव नहीं मिला।'
                  : 'No matching service area found.'}
              </div>
            )}
          </div>

          {/* Live Preview of Mapped Local Partner Stores */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 mb-2">
              <Store className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {lang === 'hi'
                  ? `${selectedObj.name.hi} से जुड़े नज़दीकी पार्टनर स्टोर:`
                  : `Nearest Mapped Stores for ${selectedObj.name.en}:`}
              </span>
            </div>
            <div className="space-y-1.5">
              {previewStores.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between text-xs bg-white rounded-xl px-2.5 py-2 border border-slate-100"
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-semibold text-slate-800 truncate">{st.name[lang]}</p>
                    <p className="text-[10px] text-slate-500 truncate">{st.address[lang]}</p>
                  </div>
                  <span className="shrink-0 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    {st.etaMins}
                  </span>
                </div>
              ))}
            </div>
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
                ? `${selectedObj.name.hi} चुनें और शॉपिंग शुरू करें`
                : `Confirm ${selectedObj.name.en} & Start Shopping`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
