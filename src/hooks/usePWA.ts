import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import {
  APP_VERSION,
  evaluateUpdateCheck,
  fetchRemoteVersionInfo,
  readDismissedUpdateRecord,
  saveDismissedUpdateRecord,
  selectReleaseNotesForLang,
  type RemoteVersionInfo,
} from '../lib/appVersion';
import { getSavedLanguage, TRANSLATIONS } from '../lib/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const STARTUP_CHECK_DELAY_MS = 4 * 1000;
const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;
const UPDATE_CHECK_THROTTLE_MS = 10 * 60 * 1000;

interface AppUpdateState {
  updateAvailable: boolean;
  swUpdateReady: boolean;
  dismissed: boolean;
  isUpdating: boolean;
  remoteInfo: RemoteVersionInfo | null;
}

let updateWatcherInitialized = false;
let updateServiceWorkerFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let lastUpdateCheckAt = 0;
let notifiedBrowserForVersion = '';
let swRegistration: ServiceWorkerRegistration | null = null;
let isCheckingVersion = false;
let updateState: AppUpdateState = {
  updateAvailable: false,
  swUpdateReady: false,
  dismissed: false,
  isUpdating: false,
  remoteInfo: null,
};

const updateListeners = new Set<(state: AppUpdateState) => void>();

function emitUpdateState() {
  const snapshot = { ...updateState };
  updateListeners.forEach((listener) => listener(snapshot));
}

function triggerBrowserUpdateNotification(remoteInfo: RemoteVersionInfo | null) {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return;
  }
  if (Notification.permission !== 'granted') return;

  const versionKey = remoteInfo?.version || 'sw-update';
  if (notifiedBrowserForVersion === versionKey) return;
  notifiedBrowserForVersion = versionKey;

  const lang = getSavedLanguage();
  const t = TRANSLATIONS[lang];
  const notes = selectReleaseNotesForLang(remoteInfo, lang);
  const title = remoteInfo
    ? `${t.appUpdateTitle} (v${remoteInfo.version})`
    : t.appUpdateTitle;
  const body = notes || t.appUpdateMsg;
  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/favicon-48x48.png',
    tag: `rtm-app-update-${versionKey}`,
  };

  if (swRegistration?.showNotification) {
    swRegistration.showNotification(title, options).catch(() => undefined);
  } else {
    try {
      new Notification(title, options);
    } catch {
      // Notification API unavailable in this context
    }
  }
}

async function checkRemoteVersionSafely(force = false): Promise<void> {
  if (isCheckingVersion) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

  const now = Date.now();
  if (!force && now - lastUpdateCheckAt < UPDATE_CHECK_THROTTLE_MS) return;

  isCheckingVersion = true;
  lastUpdateCheckAt = now;

  try {
    const remote = await fetchRemoteVersionInfo();
    if (!remote) return;

    const dismissed = readDismissedUpdateRecord();
    const evaluation = evaluateUpdateCheck(remote, APP_VERSION, dismissed, Date.now());
    if (!evaluation.hasUpdate) {
      // Only update remoteInfo if SW also isn't waiting on a newer bundle
      if (!updateState.swUpdateReady && updateState.updateAvailable) {
        updateState = {
          ...updateState,
          updateAvailable: false,
          remoteInfo: null,
        };
        emitUpdateState();
      }
      return;
    }

    const versionChanged = updateState.remoteInfo?.version !== remote.version;
    updateState = {
      ...updateState,
      updateAvailable: true,
      dismissed: versionChanged ? !evaluation.shouldNotify : updateState.dismissed,
      remoteInfo: remote,
    };
    emitUpdateState();

    if (evaluation.shouldNotify) {
      triggerBrowserUpdateNotification(remote);
    }
  } catch {
    // Never interrupt app usage on update check failures
  } finally {
    isCheckingVersion = false;
  }
}

function checkForUpdates(force = false) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  const now = Date.now();
  if (!force && now - lastUpdateCheckAt < UPDATE_CHECK_THROTTLE_MS) return;

  if (swRegistration) {
    swRegistration.update().catch(() => undefined);
  }
  void checkRemoteVersionSafely(force);
}

/**
 * Registers the Service Worker once and periodically checks /version.json
 * in the background without slowing startup, interrupting work, or failing offline.
 */
export function initAppUpdateWatcher(): void {
  if (updateWatcherInitialized || typeof window === 'undefined') return;
  updateWatcherInitialized = true;

  try {
    updateServiceWorkerFn = registerSW({
      immediate: true,
      onNeedRefresh() {
        const dismissed = readDismissedUpdateRecord();
        const remoteVersion = updateState.remoteInfo?.version || '';
        const shouldSuppress =
          remoteVersion &&
          dismissed &&
          dismissed.version === remoteVersion &&
          Date.now() - dismissed.dismissedAt < 24 * 60 * 60 * 1000;

        updateState = {
          ...updateState,
          updateAvailable: true,
          swUpdateReady: true,
          dismissed: shouldSuppress ? true : updateState.dismissed && !remoteVersion ? true : false,
        };
        emitUpdateState();

        if (!shouldSuppress) {
          triggerBrowserUpdateNotification(updateState.remoteInfo);
        }
        // Pull release notes / version metadata if not already loaded
        void checkRemoteVersionSafely(true);
      },
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          swRegistration = registration;
        }
      },
    });
  } catch {
    // Service worker unsupported or blocked in this environment
  }

  // Defer initial remote version check so app startup remains instant
  window.setTimeout(() => {
    void checkRemoteVersionSafely(true);
  }, STARTUP_CHECK_DELAY_MS);

  window.setInterval(() => {
    checkForUpdates(false);
  }, UPDATE_CHECK_INTERVAL_MS);

  window.addEventListener('online', () => {
    checkForUpdates(false);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForUpdates(false);
    }
  });
}

export async function applyPendingAppUpdate(): Promise<void> {
  updateState = { ...updateState, isUpdating: true };
  emitUpdateState();
  try {
    if (updateServiceWorkerFn && updateState.swUpdateReady) {
      await updateServiceWorkerFn(true);
      return;
    }
    if (swRegistration) {
      await swRegistration.update().catch(() => undefined);
      if (swRegistration.waiting && updateServiceWorkerFn) {
        await updateServiceWorkerFn(true);
        return;
      }
    }
    window.location.reload();
  } catch {
    updateState = { ...updateState, isUpdating: false };
    emitUpdateState();
  }
}

export function dismissAppUpdate(): void {
  const versionToDismiss = updateState.remoteInfo?.version || APP_VERSION;
  saveDismissedUpdateRecord(versionToDismiss);
  updateState = { ...updateState, dismissed: true };
  emitUpdateState();
}

export function useAppUpdate() {
  const [state, setState] = useState<AppUpdateState>(updateState);

  useEffect(() => {
    const listener = (next: AppUpdateState) => setState(next);
    updateListeners.add(listener);
    return () => {
      updateListeners.delete(listener);
    };
  }, []);

  return {
    showUpdateBanner: state.updateAvailable && !state.dismissed,
    isUpdating: state.isUpdating,
    currentVersion: APP_VERSION,
    newVersion: state.remoteInfo?.version || '',
    releaseDate: state.remoteInfo?.releaseDate || '',
    detailsUrl: state.remoteInfo?.detailsUrl || '',
    remoteInfo: state.remoteInfo,
    hasSwUpdate: state.swUpdateReady,
    applyUpdate: applyPendingAppUpdate,
    dismissUpdate: dismissAppUpdate,
  };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}
