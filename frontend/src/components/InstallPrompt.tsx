import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { Button } from './ui/Button';

export const InstallPrompt: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    if (isStandalone) return;

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsVisible(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsVisible(false);
    };
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-16 md:bottom-4 left-4 right-4 md:left-auto md:right-4 md:max-w-sm z-40">
      <div
        className="p-4 flex items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--bg)',
          border: '1px solid var(--line-strong)',
          borderRadius: 'var(--radius-btn)',
        }}
      >
        <div className="min-w-0">
          <p className="text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>
            Install app
          </p>
          <p className="text-[12px]" style={{ color: 'var(--muted)' }}>
            Quick access from your home screen.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button size="sm" onClick={handleInstallClick}>
            Install
          </Button>
          <button
            type="button"
            onClick={() => setIsVisible(false)}
            aria-label="Dismiss"
            className="inline-flex items-center justify-center bg-transparent border-0 cursor-pointer"
            style={{ minWidth: 36, minHeight: 36, color: 'var(--muted)' }}
          >
            <X size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};
