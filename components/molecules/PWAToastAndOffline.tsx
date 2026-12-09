'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '@/components/providers/PWAInstallProvider';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import type { MediumId } from '@/lib/types/curriculum';

interface PWAToastAndOfflineProps {
  medium?: MediumId;
}

export function PWAToastAndOffline({ medium = 'en' }: PWAToastAndOfflineProps) {
  const { toastMessage, dismissToast } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const isHi = medium === 'hi';

  return (
    <div
      data-nosnippet="true"
      className="pointer-events-none fixed inset-x-0 bottom-16 md:bottom-5 z-50 flex flex-col items-center gap-2 px-3"
    >
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            key="pwa-toast"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto flex max-w-md items-center gap-2.5 rounded-xl border border-slate-700/80 bg-slate-900 px-3.5 py-2.5 text-xs font-medium text-white shadow-lg dark:border-slate-700 dark:bg-slate-800"
          >
            <span className="leading-snug">{toastMessage}</span>
            <button
              type="button"
              onClick={dismissToast}
              aria-label={isHi ? 'सूचना बंद करें' : 'Dismiss notification'}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white dark:hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        )}

        {!isOnline && (
          <motion.div
            key="offline-banner"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 shadow-md dark:border-amber-700/60 dark:bg-amber-950/95 dark:text-amber-100"
          >
            <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {isHi
                ? 'ऑफ़लाइन मोड — सहेजे गए अध्याय उपलब्ध हैं।'
                : 'Offline mode — previously viewed chapters remain available.'}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
