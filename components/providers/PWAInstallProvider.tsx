'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DEFAULT_PWA_ENV,
  SmartPWAInstaller,
  type PWAInstallState,
} from '@/lib/pwa/smart-pwa-installer';

interface PWAInstallContextValue {
  state: PWAInstallState;
  guideOpen: boolean;
  guideMode: 'apple' | 'in_app' | 'manual';
  toastMessage: string | null;
  openGuide: (mode: 'apple' | 'in_app' | 'manual') => void;
  closeGuide: () => void;
  showToast: (message: string) => void;
  dismissToast: () => void;
  handlePrimaryAction: (isHindi?: boolean) => void;
  copyCurrentLink: (isHindi?: boolean) => Promise<boolean>;
}

const PWAInstallContext = createContext<PWAInstallContextValue | null>(null);

export function PWAInstallProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PWAInstallState>({
    status: 'HIDDEN',
    progress: 0,
    env: DEFAULT_PWA_ENV,
  });
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideMode, setGuideMode] = useState<'apple' | 'in_app' | 'manual'>('apple');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const installerRef = useRef<SmartPWAInstaller | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  const dismissToast = useCallback(() => {
    setToastMessage(null);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const installer = new SmartPWAInstaller(
      (nextState) => {
        setState(nextState);
      },
      {
        onInstalledToast: () => {
          showToast('App installed! Icon added to your Home Screen.');
        },
      },
    );
    installerRef.current = installer;
    installer.start();

    return () => {
      installer.destroy();
      installerRef.current = null;
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, [showToast]);

  const openGuide = useCallback((mode: 'apple' | 'in_app' | 'manual') => {
    setGuideMode(mode);
    setGuideOpen(true);
  }, []);

  const closeGuide = useCallback(() => {
    setGuideOpen(false);
  }, []);

  const handlePrimaryAction = useCallback(
    (isHindi = false) => {
      const installer = installerRef.current;
      if (!installer) return;

      const { status } = installer.state;
      if (status === 'INSTALL_NATIVE') {
        void installer.triggerNativeInstall().then((outcome) => {
          if (outcome === 'unavailable') {
            openGuide('manual');
          }
        });
      } else if (status === 'INSTALL_MANUAL') {
        installer.trackEvent('install_clicked');
        openGuide('manual');
      } else if (status === 'INSTALL_APPLE') {
        installer.trackEvent('install_clicked');
        openGuide('apple');
      } else if (status === 'IN_APP_BROWSER') {
        installer.trackEvent('install_clicked');
        openGuide('in_app');
      } else if (status === 'OPEN_APP') {
        installer.openInApp();
        showToast(
          isHindi
            ? 'इंस्टॉल किया गया ऐप खुल रहा है… यदि यह ब्राउज़र में रहे, तो होम स्क्रीन पर NCERT-ED आइकन टैप करें।'
            : 'Opening NCERT/CBSE… If it stayed in browser, tap the NCERT-ED icon on your Home Screen.',
        );
      }
    },
    [openGuide, showToast],
  );

  const copyCurrentLink = useCallback(
    async (isHindi = false): Promise<boolean> => {
      if (typeof window === 'undefined') return false;
      installerRef.current?.trackEvent('in_app_copy_link');
      const targetBrowser = state.env.isApple ? 'Safari' : 'Chrome';

      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(window.location.href);
        } else {
          const input = document.createElement('input');
          input.value = window.location.href;
          input.setAttribute('readonly', 'true');
          input.style.position = 'fixed';
          input.style.opacity = '0';
          document.body.appendChild(input);
          input.select();
          document.execCommand('copy');
          document.body.removeChild(input);
        }

        showToast(
          isHindi
            ? `लिंक कॉपी हो गया! इसे ${targetBrowser} में खोलें।`
            : `Link copied! Paste it in ${targetBrowser} to install.`,
        );
        return true;
      } catch {
        showToast(
          isHindi
            ? `इस पेज का लिंक कॉपी करें और ${targetBrowser} में खोलें।`
            : `Copy the URL from the address bar and open in ${targetBrowser}.`,
        );
        return false;
      }
    },
    [state.env.isApple, showToast],
  );

  const value = useMemo<PWAInstallContextValue>(
    () => ({
      state,
      guideOpen,
      guideMode,
      toastMessage,
      openGuide,
      closeGuide,
      showToast,
      dismissToast,
      handlePrimaryAction,
      copyCurrentLink,
    }),
    [
      state,
      guideOpen,
      guideMode,
      toastMessage,
      openGuide,
      closeGuide,
      showToast,
      dismissToast,
      handlePrimaryAction,
      copyCurrentLink,
    ],
  );

  return <PWAInstallContext.Provider value={value}>{children}</PWAInstallContext.Provider>;
}

export function usePWAInstall(): PWAInstallContextValue {
  const ctx = useContext(PWAInstallContext);
  if (!ctx) {
    throw new Error('usePWAInstall must be used within PWAInstallProvider');
  }
  return ctx;
}
