import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  RefreshCw,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { useI18n } from '../lib/i18n';
import {
  resolveConflictKeepServer,
  retryOfflineOperation,
  subscribeOfflineSync,
  triggerSync,
  type OfflineSyncSnapshot,
} from '../lib/offlineSyncEngine';
import type { OfflineOperation } from '../lib/offlineSyncCore';

function formatShortTime(ts: number | null | undefined): string {
  if (!ts) return '—';
  try {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '—';
  }
}

export const OfflineSyncWidget: React.FC = () => {
  const { t } = useI18n();
  const [sync, setSync] = useState<OfflineSyncSnapshot | null>(null);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeOfflineSync((snap) => setSync(snap));
  }, []);

  if (!sync) return null;

  const totalAttention = sync.pendingCount + sync.conflictCount + sync.failedCount;

  const statusMeta = (() => {
    switch (sync.visualState) {
      case 'syncing':
        return {
          label: t.syncSyncing,
          btn: 'bg-sky-500/25 hover:bg-sky-500/35 border-sky-300/60 text-sky-100',
          badge: 'bg-sky-400 text-slate-950',
          icon: <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin shrink-0" />,
        };
      case 'offline':
        return {
          label: t.syncOffline,
          btn: 'bg-amber-500/30 hover:bg-amber-500/40 border-amber-300/70 text-amber-100',
          badge: 'bg-amber-400 text-slate-950',
          icon: <CloudOff className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />,
        };
      case 'failed':
        return {
          label: sync.conflictCount > 0 ? t.syncConflictBadge : t.syncFailed,
          btn: 'bg-red-500/30 hover:bg-red-500/40 border-red-300/70 text-red-100',
          badge: 'bg-red-500 text-white',
          icon: <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />,
        };
      case 'pending':
        return {
          label: t.syncPending,
          btn: 'bg-amber-400/25 hover:bg-amber-400/35 border-amber-300/60 text-amber-100',
          badge: 'bg-amber-400 text-slate-950',
          icon: <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />,
        };
      case 'synced':
        return {
          label: t.syncSynced,
          btn: 'bg-emerald-500/25 hover:bg-emerald-500/35 border-emerald-300/60 text-emerald-100',
          badge: 'bg-emerald-400 text-slate-950',
          icon: <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />,
        };
      default:
        return {
          label: t.syncOnline,
          btn: 'bg-white/15 hover:bg-white/25 border-white/25 text-emerald-300',
          badge: 'bg-emerald-400 text-slate-950',
          icon: <Wifi className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />,
        };
    }
  })();

  const handleManualSync = async () => {
    setBusyId('__all__');
    try {
      await triggerSync('manual-modal');
    } finally {
      setBusyId(null);
    }
  };

  const handleRetry = async (op: OfflineOperation) => {
    setBusyId(op.id);
    try {
      await retryOfflineOperation(op.id);
    } finally {
      setBusyId(null);
    }
  };

  const handleKeepServer = async (op: OfflineOperation) => {
    setBusyId(op.id);
    try {
      await resolveConflictKeepServer(op.id);
    } finally {
      setBusyId(null);
    }
  };

  const tooltip = `${statusMeta.label}${totalAttention > 0 ? ` (${totalAttention})` : ''}`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={tooltip}
        title={tooltip}
        className={`relative btn border rounded-xl w-[32px] h-[32px] min-h-[32px] sm:w-[38px] sm:h-[38px] sm:min-h-[38px] p-0 shrink-0 inline-flex items-center justify-center transition cursor-pointer ${statusMeta.btn}`}
      >
        {statusMeta.icon}
        {totalAttention > 0 && (
          <span
            className={`absolute -top-1.5 -end-1.5 inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-extrabold leading-none shadow ${statusMeta.badge}`}
          >
            {totalAttention > 9 ? '9+' : totalAttention}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 [background:var(--theme-banner-grad)] text-white">
              <h5 className="font-bold text-sm mb-0 flex items-center gap-2">
                {statusMeta.icon}
                <span>{t.syncModalTitle}</span>
              </h5>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/15 border border-white/30 text-white font-extrabold flex items-center justify-center cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 max-h-[75vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="hotel-subtle-box p-2.5">
                  <div className="text-lg font-extrabold text-amber-600">{sync.pendingCount}</div>
                  <div className="text-[11px] text-[var(--theme-text-muted)] font-semibold">{t.syncPendingCountLabel}</div>
                </div>
                <div className="hotel-subtle-box p-2.5">
                  <div className="text-lg font-extrabold text-red-600">{sync.conflictCount}</div>
                  <div className="text-[11px] text-[var(--theme-text-muted)] font-semibold">{t.syncConflictCountLabel}</div>
                </div>
                <div className="hotel-subtle-box p-2.5">
                  <div className="text-lg font-extrabold text-rose-600">{sync.failedCount}</div>
                  <div className="text-[11px] text-[var(--theme-text-muted)] font-semibold">{t.syncFailedCountLabel}</div>
                </div>
              </div>

              <div className="hotel-subtle-box p-3 space-y-1 text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--theme-text-muted)] font-semibold">{t.syncLastSyncLabel}</span>
                  <span className="font-bold">{formatShortTime(sync.lastSyncAt)}</span>
                </div>
                {sync.unsyncedMediaCount > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--theme-text-muted)] font-semibold">{t.syncMediaPendingLabel}</span>
                    <span className="font-bold text-amber-600">{sync.unsyncedMediaCount}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--theme-text-muted)] font-semibold">{t.syncDeviceLabel}</span>
                  <span className="font-mono text-[10px]">{sync.deviceId || '—'}</span>
                </div>
              </div>

              {sync.operations.filter((o) => o.status !== 'synced').length === 0 ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-center font-bold text-emerald-700 dark:text-emerald-300">
                  {t.syncNoPendingMsg}
                </div>
              ) : (
                <div className="space-y-2">
                  {sync.operations
                    .filter((o) => o.status !== 'synced')
                    .map((op) => {
                      const isConflict = op.status === 'conflict';
                      const isFailed = op.status === 'failed';
                      return (
                        <div
                          key={op.id}
                          className={`rounded-xl border p-3 space-y-2 ${
                            isConflict
                              ? 'border-red-500/50 bg-red-500/5'
                              : isFailed
                                ? 'border-rose-400/50 bg-rose-500/5'
                                : 'border-amber-400/50 bg-amber-500/5'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-bold text-xs">
                                {op.label} — {op.target}
                              </div>
                              <div className="text-[10px] text-[var(--theme-text-muted)]">
                                {op.actorName} • {formatShortTime(op.createdAt)} • #{op.idempotencyKey.slice(-6)}
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                                isConflict
                                  ? 'bg-red-600 text-white'
                                  : isFailed
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-amber-500 text-slate-950'
                              }`}
                            >
                              {isConflict ? t.syncConflictBadge : isFailed ? t.syncFailed : t.syncPending}
                            </span>
                          </div>

                          {(op.conflictReason || op.lastError) && (
                            <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-500/10 rounded-lg p-2">
                              {op.conflictReason || op.lastError}
                            </div>
                          )}

                          {isConflict && op.serverSnapshot && (
                            <div className="grid grid-cols-1 gap-1.5 text-[10px] bg-[var(--app-surface-subtle)] rounded-lg p-2">
                              <div>
                                <span className="font-bold">{t.syncServerDataLabel} </span>
                                {op.serverSnapshot.roomNumber} ({op.serverSnapshot.status})
                                {op.serverSnapshot.guestName ? ` — ${op.serverSnapshot.guestName}` : ''}
                                {op.serverSnapshot.hasBooking
                                  ? ` — حجز: ${op.serverSnapshot.bookingCustomer || '-'}`
                                  : ''}
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-2 pt-1 flex-wrap">
                            <button
                              type="button"
                              disabled={busyId === op.id}
                              onClick={() => handleRetry(op)}
                              className="btn-grad-secondary px-2.5 py-1 text-[10px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>{t.syncRetryBtn}</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === op.id}
                              onClick={() => handleKeepServer(op)}
                              className="rounded-lg border border-rose-500/45 bg-[var(--app-surface)] text-rose-600 dark:text-rose-400 px-2.5 py-1 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{isConflict ? t.syncKeepServerBtn : t.syncDiscardBtn}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={busyId === '__all__' || sync.isSyncing}
                  onClick={handleManualSync}
                  className="btn-grad-success px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sync.isSyncing ? 'animate-spin' : ''}`} />
                  <span>{t.syncNowBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="btn-grad-secondary px-4 py-2 text-xs cursor-pointer"
                >
                  {t.close}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineSyncBlockingOverlay: React.FC = () => {
  const [sync, setSync] = useState<OfflineSyncSnapshot | null>(null);

  useEffect(() => {
    return subscribeOfflineSync((snap) => setSync(snap));
  }, []);

  const isBlocking = Boolean(sync?.isSyncing);

  useEffect(() => {
    if (!isBlocking) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const blockKeys = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', blockKeys, true);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', blockKeys, true);
    };
  }, [isBlocking]);

  if (!isBlocking) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-live="assertive"
      aria-busy="true"
      aria-label="جاري المزامنة، يرجى الانتظار"
      className="rtm-sync-overlay fixed inset-0 z-[9999] flex flex-col items-center justify-center select-none pointer-events-auto touch-none"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
      }}
    >
      <div
        dir="ltr"
        className="flex items-center justify-center gap-2.5 sm:gap-3"
        aria-hidden="true"
      >
        <span className="rtm-sync-letter rtm-sync-letter-1 text-4xl sm:text-[42px] font-extrabold leading-none">
          R
        </span>
        <span className="rtm-sync-letter rtm-sync-letter-2 text-4xl sm:text-[42px] font-extrabold leading-none">
          T
        </span>
        <span className="rtm-sync-letter rtm-sync-letter-3 text-4xl sm:text-[42px] font-extrabold leading-none">
          M
        </span>
      </div>
      <div className="rtm-sync-line mt-3 mb-2.5" aria-hidden="true" />
      <p className="rtm-sync-text text-xs sm:text-sm font-medium leading-normal tracking-normal">
        جاري المزامنة، يرجى الانتظار
      </p>
    </div>
  );
};


