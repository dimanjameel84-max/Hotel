import { useEffect, useState } from 'react';
import type { AppLanguage } from './i18n';

export type PinAttemptScope = 'login' | 'verify';

export interface PinAttemptEntry {
  failedCount: number;
  lockedUntil: number;
}

export interface PinAttemptStatus {
  failedCount: number;
  isCoolingDown: boolean;
  isBlocked: boolean;
  isDisabled: boolean;
  remainingSeconds: number;
  lastCooldownSeconds: number;
}

const attemptStore = new Map<string, PinAttemptEntry>();
const listeners = new Set<() => void>();

export const THIRD_ATTEMPT_COOLDOWN_SEC = 20;
export const FOURTH_ATTEMPT_COOLDOWN_SEC = 35;
export const MAX_FAILED_ATTEMPTS = 4;

function normalizeKey(scope: PinAttemptScope, actorKey: string): string {
  const cleaned = String(actorKey || '__ADMIN__').trim().toLowerCase() || '__admin__';
  return `${scope}::${cleaned}`;
}

function notifyListeners() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

export function getPinAttemptStatus(
  scope: PinAttemptScope,
  actorKey: string,
  now = Date.now()
): PinAttemptStatus {
  const entry = attemptStore.get(normalizeKey(scope, actorKey));
  if (!entry) {
    return {
      failedCount: 0,
      isCoolingDown: false,
      isBlocked: false,
      isDisabled: false,
      remainingSeconds: 0,
      lastCooldownSeconds: 0,
    };
  }

  const remainingMs = entry.lockedUntil - now;
  const isCoolingDown = remainingMs > 0;
  const remainingSeconds = isCoolingDown ? Math.ceil(remainingMs / 1000) : 0;
  const isBlocked = entry.failedCount >= MAX_FAILED_ATTEMPTS && !isCoolingDown;
  const lastCooldownSeconds =
    entry.failedCount >= MAX_FAILED_ATTEMPTS
      ? FOURTH_ATTEMPT_COOLDOWN_SEC
      : entry.failedCount === 3
        ? THIRD_ATTEMPT_COOLDOWN_SEC
        : 0;

  return {
    failedCount: entry.failedCount,
    isCoolingDown,
    isBlocked,
    isDisabled: isCoolingDown || isBlocked,
    remainingSeconds,
    lastCooldownSeconds,
  };
}

export function isInvalidPinError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err || '');
  return (
    msg.includes('الرمز السري غير صحيح') ||
    msg.includes('تحقق من الحساب والرمز السري') ||
    msg.includes('الحساب أو الرمز السري')
  );
}

export function recordPinFailure(
  scope: PinAttemptScope,
  actorKey: string,
  now = Date.now()
): PinAttemptStatus {
  const key = normalizeKey(scope, actorKey);
  const current = attemptStore.get(key) || { failedCount: 0, lockedUntil: 0 };

  // Do not increment while locked out or already permanently blocked
  if (current.lockedUntil > now || current.failedCount >= MAX_FAILED_ATTEMPTS) {
    return getPinAttemptStatus(scope, actorKey, now);
  }

  const nextCount = current.failedCount + 1;
  let lockedUntil = 0;

  if (nextCount === 3) {
    lockedUntil = now + THIRD_ATTEMPT_COOLDOWN_SEC * 1000;
  } else if (nextCount >= MAX_FAILED_ATTEMPTS) {
    lockedUntil = now + FOURTH_ATTEMPT_COOLDOWN_SEC * 1000;
  }

  attemptStore.set(key, {
    failedCount: nextCount,
    lockedUntil,
  });
  notifyListeners();
  return getPinAttemptStatus(scope, actorKey, now);
}

export function recordPinSuccess(scope: PinAttemptScope, actorKey: string): void {
  const key = normalizeKey(scope, actorKey);
  if (attemptStore.delete(key)) {
    notifyListeners();
  }
}

export function resetPinAttemptsForScope(scope: PinAttemptScope): void {
  const prefix = `${scope}::`;
  let changed = false;
  for (const key of Array.from(attemptStore.keys())) {
    if (key.startsWith(prefix)) {
      attemptStore.delete(key);
      changed = true;
    }
  }
  if (changed) notifyListeners();
}

export function resetAllPinAttempts(): void {
  if (attemptStore.size > 0) {
    attemptStore.clear();
    notifyListeners();
  }
}

export function getPinAttemptMessage(status: PinAttemptStatus, lang: AppLanguage): string {
  if (status.isCoolingDown) {
    const sec = status.remainingSeconds;
    if (lang === 'en') {
      return `Too many wrong PIN attempts. Please wait ${sec} second${sec === 1 ? '' : 's'} before trying again.`;
    }
    if (lang === 'ckb') {
      return `هەوڵی هەڵە زۆرە. تکایە ${sec} چرکە چاوەڕێ بکە پێش دووبارە هەوڵدان.`;
    }
    if (lang === 'kmr') {
      return `گەلەک جاران نهێنی ژمارە شاشە. ژ کەرەما خۆ ${sec} چرکە لێ رابوستە بەری دوبارە هەوڵ بدەی.`;
    }
    return `تم إدخال الرقم السري بشكل خاطئ. يرجى الانتظار ${sec} ثانية قبل المحاولة مجدداً.`;
  }

  if (status.isBlocked) {
    if (lang === 'en') {
      return 'Maximum wrong PIN attempts reached. Please exit the app and open it again to try again.';
    }
    if (lang === 'ckb') {
      return 'گەیشتیتە زۆرترین هەوڵی هەڵە. تکایە لە بەرنامەکە بچۆ دەرەوە و دووبارە بچۆ ژوورەوە بۆ هەوڵدان.';
    }
    if (lang === 'kmr') {
      return 'تە ژمارەیا هەوڵێن شاش دەرباز کر. ژ کەرەما خۆ ژ ئەپلیکەیشنێ دەرکەڤە و دوبارە ڤەکە دا بشێی هەوڵ بدەی.';
    }
    return 'تم تجاوز الحد المسموح للمحاولات الخاطئة. يرجى الخروج من التطبيق والعودة إليه مرة أخرى للمحاولة مجدداً.';
  }

  return '';
}

export function usePinAttemptStatus(scope: PinAttemptScope, actorKey: string): PinAttemptStatus {
  const [status, setStatus] = useState<PinAttemptStatus>(() =>
    getPinAttemptStatus(scope, actorKey)
  );

  useEffect(() => {
    const sync = () => {
      setStatus(getPinAttemptStatus(scope, actorKey));
    };
    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, [scope, actorKey]);

  useEffect(() => {
    if (!status.isCoolingDown) return;
    const timer = window.setInterval(() => {
      setStatus(getPinAttemptStatus(scope, actorKey));
    }, 500);
    return () => {
      window.clearInterval(timer);
    };
  }, [scope, actorKey, status.isCoolingDown]);

  return status;
}
