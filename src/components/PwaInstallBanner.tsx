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
      showToast(lang === 'hi' ? 'Asho ऐप इंस्टॉल हो गया!' : 'Asho app installed!');
    };
    const onOffline = () => setIsOffline(true);
    const onOnline = () => {
      setIsOffline(false);
      showToast(lang === 'hi' ? 'इंटरनेट वापस जुड़ गया' : 'Back online');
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
    if (outcome === 'accepted') setDeferredPrompt(null);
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
        <div className="bg-[#FFF7ED] border-b border-orange-200 text-[#9A3412] px-4 py-1.5 text-[11px] font-medium flex items-center justify-center gap-1.5">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            {lang === 'hi'
              ? 'ऑफलाइन मोड — सेव किया गया मेन्यू दिख रहा है'
              : 'Offline mode — showing cached menu'}
          </span>
        </div>
      )}

      {deferredPrompt && !dismissed && (
        <div className="mx-4 mt-3 card-surface rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icons/icon-192.png"
              alt="Asho"
              className="w-8 h-8 rounded-lg shrink-0 border border-[#E8ECF0]"
            />
            <div className="min-w-0">
              <p className="font-heading text-[12px] font-bold text-[#111827] truncate">
                {lang === 'hi' ? 'Asho ऐप इंस्टॉल करें' : 'Install Asho App'}
              </p>
              <p className="text-[11px] text-[#6B7280] truncate">
                {lang === 'hi' ? 'होम स्क्रीन से 1-टैप ऑर्डर' : 'Faster 1-tap ordering from home screen'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <Download className="w-3 h-3" />
              <span>{lang === 'hi' ? 'इंस्टॉल' : 'Install'}</span>
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss"
              className="w-7 h-7 rounded-lg text-[#6B7280] hover:bg-[#F5F7FA] flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
