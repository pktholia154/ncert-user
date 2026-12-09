'use client';

export type PWAInstallStatus =
  | 'HIDDEN'
  | 'INSTALL_NATIVE'
  | 'INSTALLING'
  | 'INSTALLED'
  | 'OPEN_APP'
  | 'INSTALL_APPLE'
  | 'IN_APP_BROWSER';

export type AppleSharePosition = 'bottom' | 'top-right' | 'mac-toolbar' | 'ios-firefox';

export interface PWAEnvironment {
  isIOS: boolean;
  isIPad: boolean;
  isMacSafari: boolean;
  isApple: boolean;
  isAndroid: boolean;
  isInAppBrowser: boolean;
  inAppBrowserName: string;
  isIOSSafari: boolean;
  isIOSChrome: boolean;
  isIOSEdge: boolean;
  isIOSFirefox: boolean;
  isStandalone: boolean;
  appleSharePosition: AppleSharePosition;
}

export interface PWAInstallState {
  status: PWAInstallStatus;
  progress: number;
  env: PWAEnvironment;
}

export type PWAFunnelEventName =
  | 'install_button_shown'
  | 'install_clicked'
  | 'install_prompt_accepted'
  | 'install_prompt_dismissed'
  | 'install_verified_complete'
  | 'open_app_clicked'
  | 'in_app_copy_link';

export interface PWAFunnelEvent {
  event: PWAFunnelEventName;
  platform: 'apple' | 'chromium' | 'in_app' | 'other';
  status: PWAInstallStatus;
  timestamp: string;
}

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface RelatedApplication {
  id?: string;
  platform: string;
  url?: string;
  version?: string;
}

interface ExtendedNavigator extends Navigator {
  standalone?: boolean;
  getInstalledRelatedApps?: () => Promise<RelatedApplication[]>;
}

const INSTALLED_STORAGE_KEY = 'ncert_plus_pwa_installed_v1';
const FUNNEL_STORAGE_KEY = 'ncert_plus_pwa_funnel_v1';

export const DEFAULT_PWA_ENV: PWAEnvironment = {
  isIOS: false,
  isIPad: false,
  isMacSafari: false,
  isApple: false,
  isAndroid: false,
  isInAppBrowser: false,
  inAppBrowserName: 'this app',
  isIOSSafari: false,
  isIOSChrome: false,
  isIOSEdge: false,
  isIOSFirefox: false,
  isStandalone: false,
  appleSharePosition: 'bottom',
};

function detectInAppBrowserName(ua: string): string {
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/WhatsApp/i.test(ua)) return 'WhatsApp';
  if (/FBAN|FBAV/i.test(ua)) return 'Facebook';
  if (/LinkedInApp/i.test(ua)) return 'LinkedIn';
  if (/Snapchat/i.test(ua)) return 'Snapchat';
  if (/Line\//i.test(ua)) return 'LINE';
  if (/MicroMessenger/i.test(ua)) return 'WeChat';
  if (/TikTok|BytedanceWebview/i.test(ua)) return 'TikTok';
  if (/Twitter/i.test(ua)) return 'X';
  return 'this app';
}

export function detectPWAEnvironment(): PWAEnvironment {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return DEFAULT_PWA_ENV;
  }

  const nav = navigator as ExtendedNavigator;
  const ua = nav.userAgent || '';

  // Handles iPhone, iPod, and iPadOS (which reports as MacIntel with touch)
  const isIPad =
    /iPad/.test(ua) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  const isIOS = /iPad|iPhone|iPod/.test(ua) || isIPad;
  const isMacSafari =
    /^((?!chrome|crios|edg|edgios|fxios|firefox|opr|android).)*safari/i.test(ua) &&
    /Macintosh/.test(ua) &&
    !isIOS;
  const isAndroid = /Android/i.test(ua);

  const isInAppBrowser =
    /FBAN|FBAV|Instagram|WhatsApp|Line\/|Snapchat|LinkedInApp|MicroMessenger|Twitter|TikTok|BytedanceWebview/i.test(
      ua,
    );
  const inAppBrowserName = isInAppBrowser ? detectInAppBrowserName(ua) : '';

  const isIOSChrome = isIOS && /CriOS/i.test(ua);
  const isIOSEdge = isIOS && /EdgiOS/i.test(ua);
  const isIOSFirefox = isIOS && /FxiOS/i.test(ua);
  const isIOSSafari = isIOS && !isIOSChrome && !isIOSEdge && !isIOSFirefox;

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    nav.standalone === true ||
    document.referrer.includes('android-app://');

  let appleSharePosition: AppleSharePosition = 'top-right';
  if (isMacSafari) {
    appleSharePosition = 'mac-toolbar';
  } else if (isIOSFirefox) {
    appleSharePosition = 'ios-firefox';
  } else if (isIOSSafari && !isIPad) {
    appleSharePosition = 'bottom';
  }

  return {
    isIOS,
    isIPad,
    isMacSafari,
    isApple: isIOS || isMacSafari,
    isAndroid,
    isInAppBrowser,
    inAppBrowserName,
    isIOSSafari,
    isIOSChrome,
    isIOSEdge,
    isIOSFirefox,
    isStandalone,
    appleSharePosition,
  };
}

function safeReadFlag(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteFlag(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore private mode storage errors
  }
}

function safeRemoveFlag(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore private mode storage errors
  }
}

export class SmartPWAInstaller {
  private onStateChange: (state: PWAInstallState) => void;
  private onInstalledToast?: () => void;
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private progressTimer: ReturnType<typeof setInterval> | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private morphTimer: ReturnType<typeof setTimeout> | null = null;
  private appInstalledEventFired = false;
  private shownEventLogged = false;
  private destroyed = false;
  private cleanups: Array<() => void> = [];

  public state: PWAInstallState;

  constructor(
    onStateChange: (state: PWAInstallState) => void,
    options?: { onInstalledToast?: () => void },
  ) {
    this.onStateChange = onStateChange;
    this.onInstalledToast = options?.onInstalledToast;
    this.state = {
      status: 'HIDDEN',
      progress: 0,
      env: detectPWAEnvironment(),
    };
  }

  public start(): void {
    if (typeof window === 'undefined' || this.destroyed) return;
    void this.init();
  }

  public destroy(): void {
    this.destroyed = true;
    this.clearTimers();
    for (const cleanup of this.cleanups) {
      cleanup();
    }
    this.cleanups = [];
  }

  private clearTimers(): void {
    if (this.progressTimer) {
      clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.morphTimer) {
      clearTimeout(this.morphTimer);
      this.morphTimer = null;
    }
  }

  private getPlatformBucket(): PWAFunnelEvent['platform'] {
    const { env } = this.state;
    if (env.isInAppBrowser) return 'in_app';
    if (env.isApple) return 'apple';
    return 'chromium';
  }

  public trackEvent(event: PWAFunnelEventName): void {
    if (typeof window === 'undefined') return;
    const payload: PWAFunnelEvent = {
      event,
      platform: this.getPlatformBucket(),
      status: this.state.status,
      timestamp: new Date().toISOString(),
    };
    try {
      const existingRaw = safeReadFlag(FUNNEL_STORAGE_KEY);
      const existing: PWAFunnelEvent[] = existingRaw ? (JSON.parse(existingRaw) as PWAFunnelEvent[]) : [];
      const next = [payload, ...existing].slice(0, 30);
      safeWriteFlag(FUNNEL_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('ncert:pwa-funnel', { detail: payload }));
    } catch {
      // Ignore analytics storage errors
    }
  }

  private emit(patch: Partial<PWAInstallState>): void {
    if (this.destroyed) return;
    this.state = { ...this.state, ...patch };
    this.onStateChange(this.state);

    if (
      !this.shownEventLogged &&
      (this.state.status === 'INSTALL_NATIVE' ||
        this.state.status === 'INSTALL_APPLE' ||
        this.state.status === 'IN_APP_BROWSER' ||
        this.state.status === 'OPEN_APP')
    ) {
      this.shownEventLogged = true;
      this.trackEvent('install_button_shown');
    }
  }

  private registerServiceWorker(): void {
    if (!('serviceWorker' in navigator)) return;
    const register = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch(() => {
          // Non-fatal in restricted/sandboxed preview frames
        });
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
      this.cleanups.push(() => window.removeEventListener('load', register));
    }
  }

  private async init(): Promise<void> {
    const env = detectPWAEnvironment();
    this.state = { ...this.state, env };

    // Always register service worker so Chromium can evaluate installability
    this.registerServiceWorker();

    // 1. Already running inside the installed PWA -> Hide completely
    if (env.isStandalone) {
      this.emit({ status: 'HIDDEN', progress: 0 });
      return;
    }

    // 2. Listen for live standalone transition (user installs & switches display mode)
    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        this.clearTimers();
        this.emit({
          status: 'HIDDEN',
          progress: 0,
          env: detectPWAEnvironment(),
        });
      }
    };
    if (typeof standaloneQuery.addEventListener === 'function') {
      standaloneQuery.addEventListener('change', handleDisplayModeChange);
      this.cleanups.push(() =>
        standaloneQuery.removeEventListener('change', handleDisplayModeChange),
      );
    }

    // 3. In-app WebView (Instagram, WhatsApp, Facebook, LinkedIn, etc.)
    if (env.isInAppBrowser) {
      this.emit({ status: 'IN_APP_BROWSER', progress: 0 });
      return;
    }

    // 4. Apple Devices (iOS / iPadOS / macOS Safari — no beforeinstallprompt support)
    if (env.isApple) {
      this.emit({ status: 'INSTALL_APPLE', progress: 0 });
      return;
    }

    // 5. Non-Apple Chromium listeners (attach BEFORE async installed check so no event is missed)
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      this.deferredPrompt = event as BeforeInstallPromptEvent;
      // Browser offering install confirms the app is NOT installed (cleanly handles uninstall/reinstall)
      safeRemoveFlag(INSTALLED_STORAGE_KEY);
      this.appInstalledEventFired = false;
      this.clearTimers();
      this.emit({ status: 'INSTALL_NATIVE', progress: 0 });
    };

    const handleAppInstalled = () => {
      this.deferredPrompt = null;
      this.appInstalledEventFired = true;
      this.confirmRealInstallation();
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    this.cleanups.push(() => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    });

    // 6. Check if PWA is ALREADY installed on this device
    const alreadyInstalled = await this.checkIsInstalledOnDevice();
    if (this.destroyed) return;
    if (alreadyInstalled && !this.deferredPrompt) {
      this.emit({ status: 'OPEN_APP', progress: 0 });
    }
  }

  public async checkIsInstalledOnDevice(): Promise<boolean> {
    const nav = navigator as ExtendedNavigator;
    if (typeof nav.getInstalledRelatedApps === 'function') {
      try {
        const apps = await nav.getInstalledRelatedApps();
        if (Array.isArray(apps) && apps.length > 0) {
          safeWriteFlag(INSTALLED_STORAGE_KEY, '1');
          return true;
        }
      } catch {
        // Blocked in cross-origin iframe or unsupported context -> fall back below
      }
    }
    return safeReadFlag(INSTALLED_STORAGE_KEY) === '1';
  }

  public async triggerNativeInstall(): Promise<boolean> {
    if (!this.deferredPrompt) return false;
    this.trackEvent('install_clicked');

    try {
      await this.deferredPrompt.prompt();
      const { outcome } = await this.deferredPrompt.userChoice;

      if (outcome === 'accepted') {
        this.deferredPrompt = null;
        this.trackEvent('install_prompt_accepted');
        this.startProgressAndVerify();
        return true;
      }

      this.trackEvent('install_prompt_dismissed');
      return false;
    } catch {
      return false;
    }
  }

  private startProgressAndVerify(): void {
    this.clearTimers();
    this.emit({ status: 'INSTALLING', progress: 15 });

    let currentProgress = 15;
    this.progressTimer = setInterval(() => {
      if (this.state.status !== 'INSTALLING') {
        if (this.progressTimer) {
          clearInterval(this.progressTimer);
          this.progressTimer = null;
        }
        return;
      }
      // Smoothly ease toward 92% while waiting for real OS icon/WebAPK confirmation
      currentProgress = Math.min(92, currentProgress + Math.max(2, (92 - currentProgress) * 0.16));
      this.emit({ progress: Math.round(currentProgress) });
    }, 320);

    this.pollUntilInstalled();
  }

  private pollUntilInstalled(): void {
    const startTime = Date.now();
    const maxWaitMs = 15000;
    const nav = navigator as ExtendedNavigator;
    const hasRelatedAppsApi = typeof nav.getInstalledRelatedApps === 'function';

    const check = async () => {
      if (
        this.destroyed ||
        this.state.status === 'INSTALLED' ||
        this.state.status === 'OPEN_APP' ||
        this.state.status === 'HIDDEN'
      ) {
        this.clearTimers();
        return;
      }

      // Primary verification: OS registry reports installed WebAPK / Desktop PWA
      if (hasRelatedAppsApi && nav.getInstalledRelatedApps) {
        try {
          const apps = await nav.getInstalledRelatedApps();
          if (Array.isArray(apps) && apps.length > 0) {
            this.finishInstallSuccess();
            return;
          }
        } catch {
          // Ignore iframe/permission errors
        }
      }

      const elapsed = Date.now() - startTime;

      // On Desktop Chrome (or if related_applications origin differs on preview),
      // once `appinstalled` fires and brief progress completes (~1.5s), confirm install.
      if (this.appInstalledEventFired && (!this.state.env.isAndroid || !hasRelatedAppsApi) && elapsed >= 1400) {
        this.finishInstallSuccess();
        return;
      }

      // On Android, if `appinstalled` fired AND we've waited >= 4.5s for WebAPK registration, confirm cleanly
      if (this.appInstalledEventFired && elapsed >= 4500) {
        this.finishInstallSuccess();
        return;
      }

      // Final safety ceiling so progress never stalls forever
      if (elapsed >= maxWaitMs) {
        this.finishInstallSuccess();
        return;
      }

      this.pollTimer = setTimeout(() => {
        void check();
      }, 900);
    };

    void check();
  }

  private confirmRealInstallation(): void {
    if (this.state.status === 'INSTALLING') {
      const nav = navigator as ExtendedNavigator;
      if (typeof nav.getInstalledRelatedApps !== 'function' && !this.state.env.isAndroid) {
        this.finishInstallSuccess();
      }
      // Otherwise let pollUntilInstalled confirm via getInstalledRelatedApps() / timing window
      return;
    }

    if (this.state.status !== 'INSTALLED' && this.state.status !== 'OPEN_APP') {
      // User installed via the browser's built-in address-bar icon directly
      this.finishInstallSuccess();
    }
  }

  private finishInstallSuccess(): void {
    this.clearTimers();
    safeWriteFlag(INSTALLED_STORAGE_KEY, '1');
    this.emit({ status: 'INSTALLED', progress: 100 });
    this.trackEvent('install_verified_complete');
    this.onInstalledToast?.();

    // Hold "Installed" celebration briefly, then morph into "Open App"
    this.morphTimer = setTimeout(() => {
      if (this.destroyed) return;
      const latestEnv = detectPWAEnvironment();
      if (latestEnv.isStandalone) {
        this.emit({ status: 'HIDDEN', progress: 0, env: latestEnv });
      } else {
        this.emit({ status: 'OPEN_APP', progress: 0, env: latestEnv });
      }
    }, 3200);
  }

  /**
   * Triggers OS / Chromium PWA Link Capturing while preserving the user's current route,
   * using a native anchor navigation (avoiding window.open).
   */
  public openInApp(): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    this.trackEvent('open_app_clicked');

    try {
      const targetUrl = new URL(window.location.href);
      targetUrl.searchParams.set('source', 'pwa_handoff');

      const anchor = document.createElement('a');
      anchor.href = targetUrl.toString();
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return true;
    } catch {
      return false;
    }
  }
}
