'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  Copy,
  Monitor,
  MoreHorizontal,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '@/components/providers/PWAInstallProvider';
import type { MediumId } from '@/lib/types/curriculum';

interface PWAInstallSheetProps {
  medium?: MediumId;
}

export function PWAInstallSheet({ medium = 'en' }: PWAInstallSheetProps) {
  const { state, guideOpen, guideMode, closeGuide, copyCurrentLink } = usePWAInstall();
  const [copied, setCopied] = useState(false);
  const { env } = state;
  const isHi = medium === 'hi';

  const handleClose = () => {
    setCopied(false);
    closeGuide();
  };

  useEffect(() => {
    if (!guideOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCopied(false);
        closeGuide();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [guideOpen, closeGuide]);

  const handleCopy = async () => {
    const ok = await copyCurrentLink(isHi);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2600);
    }
  };

  const isInApp = guideMode === 'in_app';
  const isManualBrowser = guideMode === 'manual';
  const isMacSafari = !isInApp && !isManualBrowser && env.appleSharePosition === 'mac-toolbar';
  const isIOSFirefox = !isInApp && !isManualBrowser && env.appleSharePosition === 'ios-firefox';
  const isBottomShare = !isInApp && !isManualBrowser && env.appleSharePosition === 'bottom';
  const recommendedBrowser = env.isApple ? 'Safari' : 'Chrome';

  let title = isHi ? 'होम स्क्रीन पर इंस्टॉल करें' : 'Install on Home Screen';
  if (isInApp) {
    title = isHi
      ? `${recommendedBrowser} में खोलकर इंस्टॉल करें`
      : `Open in ${recommendedBrowser} to Install`;
  } else if (isManualBrowser) {
    title = isHi ? 'NCERT/CBSE ऐप इंस्टॉल करें' : 'Install NCERT/CBSE';
  } else if (isMacSafari) {
    title = isHi ? 'Mac Dock में जोड़ें' : 'Add NCERT/CBSE to Mac Dock';
  } else if (isIOSFirefox) {
    title = isHi ? 'Safari में खोलकर इंस्टॉल करें' : 'Open in Safari to Install';
  } else if (env.isIPad) {
    title = isHi ? 'अपने iPad पर इंस्टॉल करें' : 'Install on Your iPad';
  } else {
    title = isHi ? 'अपने iPhone पर इंस्टॉल करें' : 'Install on Your iPhone';
  }

  return (
    <AnimatePresence>
      {guideOpen && (
        <motion.div
          key="pwa-sheet-backdrop"
          data-nosnippet="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
        >
          <motion.div
            key="pwa-sheet-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-sheet-title"
            initial={{ y: 40, opacity: 0.92 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white px-5 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-slate-800 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            {/* Mobile Drag Handle */}
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden"
            />

            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-xs">
                  {isMacSafari ? (
                    <Monitor className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Smartphone className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <h2
                    id="pwa-sheet-title"
                    className="font-display text-base font-bold leading-tight text-slate-900 dark:text-white"
                  >
                    {title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {isInApp
                      ? isHi
                        ? `${env.inAppBrowserName || 'इन-ऐप ब्राउज़र'} सीधे इंस्टॉल की अनुमति नहीं देता।`
                        : `${env.inAppBrowserName || 'In-app browsers'} block direct home screen installs.`
                      : isHi
                        ? 'तेज़, फ़ुल-स्क्रीन अध्ययन अनुभव'
                        : 'Fast, full-screen study experience with offline support'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                aria-label={isHi ? 'बंद करें' : 'Close install guide'}
                className="inline-flex h-11 w-11 -mr-2 -mt-1 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition-colors"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Adaptive Visual Step Instructions */}
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              {isManualBrowser ? (
                <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono-num text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      1
                    </span>
                    <span className="leading-snug">
                      {isHi ? (
                        <>
                          अपने ब्राउज़र के एड्रेस बार में{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            Install
                          </strong>{' '}
                          आइकन या मेनू{' '}
                          <MoreHorizontal
                            className="inline h-4 w-4 mx-0.5 align-text-bottom text-slate-900 dark:text-white"
                            aria-hidden="true"
                          />{' '}
                          खोलें।
                        </>
                      ) : (
                        <>
                          Click the{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            Install
                          </strong>{' '}
                          icon in your browser address bar, or open the browser menu{' '}
                          <MoreHorizontal
                            className="inline h-4 w-4 mx-0.5 align-text-bottom text-slate-900 dark:text-white"
                            aria-hidden="true"
                          />
                          .
                        </>
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono-num text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      2
                    </span>
                    <span className="leading-snug">
                      {isHi ? (
                        <>
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            Install app
                          </strong>{' '}
                          या{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            Add to Home screen
                          </strong>{' '}
                          चुनें।
                        </>
                      ) : (
                        <>
                          Choose{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            Install app
                          </strong>{' '}
                          or{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            Add to Home screen
                          </strong>{' '}
                          to launch NCERT/CBSE in standalone mode.
                        </>
                      )}
                    </span>
                  </li>
                </ol>
              ) : isInApp ? (
                <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono-num text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      1
                    </span>
                    <span className="leading-snug">
                      {isHi ? (
                        <>
                          मेनू <MoreHorizontal className="inline h-4 w-4 mx-0.5 align-text-bottom text-slate-900 dark:text-white" aria-hidden="true" /> या{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">Share</strong> आइकन पर टैप करें।
                        </>
                      ) : (
                        <>
                          Tap the{' '}
                          <MoreHorizontal className="inline h-4 w-4 mx-0.5 align-text-bottom text-slate-900 dark:text-white" aria-hidden="true" />{' '}
                          menu or <strong className="font-semibold text-slate-900 dark:text-white">Share</strong> icon in{' '}
                          {env.inAppBrowserName || 'this app'}.
                        </>
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono-num text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      2
                    </span>
                    <span className="leading-snug">
                      {isHi ? (
                        <>
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            Open in {recommendedBrowser}
                          </strong>{' '}
                          चुनें।
                        </>
                      ) : (
                        <>
                          Choose{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            Open in {recommendedBrowser}
                          </strong>
                          .
                        </>
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono-num text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      3
                    </span>
                    <span className="leading-snug">
                      {isHi ? (
                        <>
                          फिर ऊपर बार में <strong className="font-semibold text-slate-900 dark:text-white">इंस्टॉल</strong> बटन पर टैप करें।
                        </>
                      ) : (
                        <>
                          Then tap <strong className="font-semibold text-slate-900 dark:text-white">Install App</strong> on the top bar.
                        </>
                      )}
                    </span>
                  </li>
                </ol>
              ) : isMacSafari ? (
                <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono-num text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      1
                    </span>
                    <span className="leading-snug">
                      {isHi ? (
                        <>
                          ऊपर दाईं ओर Safari टूलबार में{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">Share</strong>{' '}
                          <Share className="inline h-3.5 w-3.5 mx-0.5 align-text-bottom text-indigo-600 dark:text-indigo-400" aria-hidden="true" />{' '}
                          या <strong className="font-semibold text-slate-900 dark:text-white">File</strong> मेनू पर क्लिक करें।
                        </>
                      ) : (
                        <>
                          Click the{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">Share</strong>{' '}
                          <Share className="inline h-3.5 w-3.5 mx-0.5 align-text-bottom text-indigo-600 dark:text-indigo-400" aria-hidden="true" />{' '}
                          button in the top-right Safari toolbar (or open the{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">File</strong> menu).
                        </>
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono-num text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      2
                    </span>
                    <span className="leading-snug">
                      {isHi ? (
                        <>
                          <strong className="font-semibold text-slate-900 dark:text-white">Add to Dock</strong> चुनें, फिर{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">Add</strong> पर क्लिक करें।
                        </>
                      ) : (
                        <>
                          Click{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">Add to Dock</strong>, then confirm{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">Add</strong>.
                        </>
                      )}
                    </span>
                  </li>
                </ol>
              ) : isIOSFirefox ? (
                <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono-num text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      1
                    </span>
                    <span className="leading-snug">
                      {isHi
                        ? 'नीचे दिए बटन से ऐप लिंक कॉपी करें और Safari में खोलें।'
                        : 'Copy the app link below and open it in Safari (Firefox on iOS does not support Home Screen apps).'}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono-num text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      2
                    </span>
                    <span className="leading-snug">
                      {isHi ? (
                        <>
                          Safari में <strong className="font-semibold text-slate-900 dark:text-white">Share</strong> →{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">Add to Home Screen</strong> टैप करें।
                        </>
                      ) : (
                        <>
                          In Safari, tap <strong className="font-semibold text-slate-900 dark:text-white">Share</strong>{' '}
                          <Share className="inline h-3.5 w-3.5 mx-0.5 align-text-bottom text-indigo-600 dark:text-indigo-400" aria-hidden="true" />{' '}
                          then <strong className="font-semibold text-slate-900 dark:text-white">Add to Home Screen</strong>.
                        </>
                      )}
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono-num text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      1
                    </span>
                    <span className="leading-snug">
                      {isHi ? (
                        <>
                          ब्राउज़र के{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            {isBottomShare ? 'नीचे बीच में' : 'ऊपर दाईं ओर'}
                          </strong>{' '}
                          स्थित <strong className="font-semibold text-slate-900 dark:text-white">Share</strong>{' '}
                          <Share className="inline h-3.5 w-3.5 mx-0.5 align-text-bottom text-indigo-600 dark:text-indigo-400" aria-hidden="true" />{' '}
                          बटन पर टैप करें।
                        </>
                      ) : (
                        <>
                          Tap the{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">Share</strong>{' '}
                          <Share className="inline h-3.5 w-3.5 mx-0.5 align-text-bottom text-indigo-600 dark:text-indigo-400" aria-hidden="true" />{' '}
                          button at the{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            {isBottomShare ? 'bottom center' : 'top right'}
                          </strong>{' '}
                          of your browser.
                        </>
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono-num text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      2
                    </span>
                    <span className="leading-snug">
                      {isHi ? (
                        <>
                          नीचे स्क्रॉल करें और{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            Add to Home Screen
                          </strong>{' '}
                          <PlusSquare className="inline h-3.5 w-3.5 mx-0.5 align-text-bottom text-indigo-600 dark:text-indigo-400" aria-hidden="true" />{' '}
                          पर टैप करें।
                        </>
                      ) : (
                        <>
                          Scroll down and tap{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            Add to Home Screen
                          </strong>{' '}
                          <PlusSquare className="inline h-3.5 w-3.5 mx-0.5 align-text-bottom text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                          .
                        </>
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono-num text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      3
                    </span>
                    <span className="leading-snug">
                      {isHi ? (
                        <>
                          सुनिश्चित करें कि{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            Open as Web App
                          </strong>{' '}
                          चालू है, फिर <strong className="font-semibold text-slate-900 dark:text-white">Add</strong> पर टैप करें।
                        </>
                      ) : (
                        <>
                          Keep{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            Open as Web App
                          </strong>{' '}
                          on, then tap{' '}
                          <strong className="font-semibold text-slate-900 dark:text-white">Add</strong>.
                        </>
                      )}
                    </span>
                  </li>
                </ol>
              )}
            </div>

            {/* Footer Action / Directional Pointer */}
            <div className="mt-5">
              {isInApp || isIOSFirefox ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[0.98] transition-all dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400"
                  >
                    {copied ? (
                      <>
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>{isHi ? 'लिंक कॉपी हो गया' : 'Link Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        <span>{isHi ? 'ऐप लिंक कॉपी करें' : 'Copy App Link'}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {isHi ? 'ठीक है' : 'Done'}
                  </button>
                </div>
              ) : isManualBrowser ? (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                  <span className="flex items-center gap-2">
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    <span>
                      {isHi
                        ? 'ब्राउज़र के ऊपर दाईं ओर Install या मेनू आइकन देखें'
                        : 'Look for the Install icon or browser menu in the top-right bar'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="shrink-0 font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
                  >
                    {isHi ? 'बंद करें' : 'Got it'}
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                  <span className="flex items-center gap-2">
                    {isBottomShare ? (
                      <ArrowDown className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    )}
                    <span>
                      {isMacSafari
                        ? isHi
                          ? 'Mac Dock में स्टैंडअलोन ऐप के रूप में खुलता है'
                          : 'Launches as a standalone Mac app from your Dock'
                        : isBottomShare
                          ? isHi
                            ? 'Safari के निचले टूलबार में Share आइकन देखें'
                            : 'Look for the Share icon in the bottom Safari bar'
                          : isHi
                            ? 'ब्राउज़र के ऊपर दाईं ओर Share आइकन देखें'
                            : 'Look for the Share icon in the top-right bar'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="shrink-0 font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
                  >
                    {isHi ? 'बंद करें' : 'Got it'}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
