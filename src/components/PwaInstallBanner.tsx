import React, { useEffect, useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'asho_pwa_install_dismissed_v1';

export const PwaInstallBanner: React.FC = () => {
  const { lang, showToast } = useApp();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      showToast(
        lang === 'hi'
          ? 'Asho ऐप आपके फोन में इंस्टॉल हो गया! 🎉'
          : 'Asho app installed on your phone! 🎉'
      );
    };
    const onOffline = () => setIsOffline(true);
    const onOnline = () => {
      setIsOffline(false);
      showToast(lang === 'hi' ? 'इंटरनेट वापस जुड़ गया!' : 'Back online!');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [lang, showToast]);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, 'true');
    } catch {
      // ignore
    }
  };

  return (
    <>
      {isOffline && (
        <div className="bg-amber-500 text-slate-950 px-3.5 py-1.5 text-[11px] font-extrabold flex items-center justify-center gap-1.5">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            {lang === 'hi'
              ? 'नेटवर्क धीमा / ऑफलाइन — सेव किया गया कैटलॉग दिख रहा है'
              : 'Offline / Slow Network — Showing cached catalog'}
          </span>
        </div>
      )}

      {deferredPrompt && !dismissed && (
        <div className="mx-3.5 mt-2.5 rounded-2xl bg-emerald-950 text-white px-3.5 py-2.5 flex items-center justify-between gap-2.5 shadow-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icons/icon-192.png"
              alt="Asho App"
              className="w-9 h-9 rounded-xl shrink-0 border border-white/15"
            />
            <div className="min-w-0">
              <p className="text-xs font-extrabold truncate">
                {lang === 'hi' ? 'Asho ऐप इंस्टॉल करें' : 'Install Asho App'}
              </p>
              <p className="text-[10px] text-emerald-200 truncate">
                {lang === 'hi'
                  ? 'तेज़ लोडिंग और होम स्क्रीन से 1-टैप ऑर्डर'
                  : 'Fast loading & 1-tap ordering from home screen'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 transition"
            >
              <Download className="w-3 h-3" />
              <span>{lang === 'hi' ? 'इंस्टॉल' : 'Install'}</span>
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install banner"
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
