import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  PlayCircle,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  cleanupOldServiceRequests,
  updateServiceRequestStatusAndReply,
} from '../lib/guestServices';
import { useI18n } from '../lib/i18n';
import { SoundFX } from '../lib/utils';
import type { ServiceRequestRecord, ServiceRequestStatus } from '../types';
import { getServiceCategoryIcon, getServiceCategoryLabel } from './GuestServicePortal';

interface Props {
  open: boolean;
  hotelId: string;
  actorName: string;
  requests: ServiceRequestRecord[];
  initialRoomFilter?: string;
  isAdmin?: boolean;
  onClose: () => void;
}

type FilterTab = 'pending' | 'in_progress' | 'done' | 'all';

function formatTimeShort(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const ServiceRequestsModal: React.FC<Props> = ({
  open,
  hotelId,
  actorName,
  requests,
  initialRoomFilter = '',
  isAdmin = false,
  onClose,
}) => {
  const { t, tf } = useI18n();
  const [tab, setTab] = useState<FilterTab>('pending');
  const [roomFilter, setRoomFilter] = useState(initialRoomFilter);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState('');
  const [cleaningOld, setCleaningOld] = useState(false);
  const [cleanupNotice, setCleanupNotice] = useState('');
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });

  // Sync incoming room filter when modal opens
  React.useEffect(() => {
    if (open) {
      setRoomFilter(initialRoomFilter);
      if (initialRoomFilter) setTab('all');
      else setTab('pending');
    }
  }, [open, initialRoomFilter]);

  const counts = useMemo(() => {
    let pending = 0;
    let inProgress = 0;
    let done = 0;
    requests.forEach((r) => {
      if (r.status === 'pending') pending++;
      else if (r.status === 'in_progress') inProgress++;
      else if (r.status === 'done') done++;
    });
    return { pending, inProgress, done, all: requests.length };
  }, [requests]);

  const filtered = useMemo(() => {
    const cleanRoom = roomFilter.trim().toLowerCase();
    return requests.filter((r) => {
      if (cleanRoom && r.roomNumber.trim().toLowerCase() !== cleanRoom) return false;
      if (tab === 'all') return true;
      return r.status === tab;
    });
  }, [requests, tab, roomFilter]);

  if (!open) return null;

  const handleEnableBrowserAlerts = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPerm(perm);
    } catch {
      // ignore permission errors
    }
  };

  const handleCleanupOldRequests = async () => {
    if (!isAdmin || cleaningOld) return;
    setCleaningOld(true);
    setCleanupNotice('');
    try {
      const removed = await cleanupOldServiceRequests(hotelId, 30);
      setCleanupNotice(
        removed > 0 ? tf('gsCleanupDoneMsg', { count: removed }) : t.gsCleanupNoneMsg
      );
      SoundFX.playOperation();
    } catch {
      setCleanupNotice(t.gsCleanupNoneMsg);
    } finally {
      setCleaningOld(false);
    }
  };

  const handleUpdateStatus = async (req: ServiceRequestRecord, status: ServiceRequestStatus) => {
    setBusyId(req.id);
    try {
      const draft = replyDrafts[req.id];
      await updateServiceRequestStatusAndReply({
        hotelId,
        request: req,
        status,
        staffReply: draft !== undefined ? draft : undefined,
        handledBy: actorName,
      });
      if (draft !== undefined) {
        setReplyDrafts((prev) => {
          const next = { ...prev };
          delete next[req.id];
          return next;
        });
      }
      SoundFX.playOperation();
    } catch {
      // handled gracefully
    } finally {
      setBusyId('');
    }
  };

  const handleSendReply = async (req: ServiceRequestRecord) => {
    const text = String(replyDrafts[req.id] || '').trim();
    if (!text) return;
    setBusyId(req.id);
    try {
      await updateServiceRequestStatusAndReply({
        hotelId,
        request: req,
        staffReply: text,
        status: req.status === 'pending' ? 'in_progress' : req.status,
        handledBy: actorName,
      });
      setReplyDrafts((prev) => {
        const next = { ...prev };
        delete next[req.id];
        return next;
      });
      SoundFX.playMessage();
    } catch {
      // handled gracefully
    } finally {
      setBusyId('');
    }
  };

  const tabs: Array<{ key: FilterTab; label: string; count: number }> = [
    { key: 'pending', label: t.gsFilterPending, count: counts.pending },
    { key: 'in_progress', label: t.gsFilterInProgress, count: counts.inProgress },
    { key: 'done', label: t.gsFilterDone, count: counts.done },
    { key: 'all', label: t.gsFilterAll, count: counts.all },
  ];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] shadow-2xl border border-[var(--theme-border-soft)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 bg-[var(--theme-accent-primary)] text-white shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <BellRing className="w-5 h-5 shrink-0" />
            <h5 className="font-extrabold text-sm sm:text-base mb-0 truncate">
              {t.gsModalTitle}
              {roomFilter ? ` — ${t.publicRoomUnit} ${roomFilter}` : ''}
            </h5>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {roomFilter && (
              <button
                type="button"
                onClick={() => setRoomFilter('')}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold cursor-pointer"
              >
                {t.gsFilterAll}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs & optional browser alerts toggle */}
        <div className="px-4 py-3 border-b border-[var(--theme-border-soft)] flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {tabs.map((tb) => (
              <button
                key={tb.key}
                type="button"
                onClick={() => setTab(tb.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition tabular-nums ${
                  tab === tb.key
                    ? 'bg-[var(--theme-accent-primary)] text-white'
                    : 'bg-[var(--theme-surface-light)] border border-[var(--theme-border-soft)] text-[var(--theme-text-main)]'
                }`}
              >
                {tb.label} ({tb.count})
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {isAdmin && (
              <button
                type="button"
                onClick={() => void handleCleanupOldRequests()}
                disabled={cleaningOld}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.gsCleanupBtn}</span>
              </button>
            )}
            {notifPerm !== 'unsupported' && (
              <button
                type="button"
                onClick={handleEnableBrowserAlerts}
                disabled={notifPerm === 'granted'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                  notifPerm === 'granted'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 cursor-default'
                    : 'btn-grad-secondary'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{notifPerm === 'granted' ? t.gsBrowserNotifOn : t.gsEnableBrowserNotif}</span>
              </button>
            )}
          </div>
        </div>

        {cleanupNotice && (
          <div className="px-4 py-2 bg-emerald-500/10 border-b border-emerald-500/25 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2 shrink-0">
            <span>{cleanupNotice}</span>
            <button
              type="button"
              onClick={() => setCleanupNotice('')}
              className="text-xs opacity-75 hover:opacity-100 cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* List */}
        <div className="p-4 overflow-y-auto space-y-3 flex-1">
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-sm text-[var(--theme-text-muted)]">
              {t.gsNoStaffRequests}
            </div>
          ) : (
            filtered.map((req) => {
              const isBusy = busyId === req.id;
              const isFromStaff = req.sender === 'staff';
              const catLabel = getServiceCategoryLabel(
                req.category,
                t as unknown as Record<string, string>
              );

              return (
                <div
                  key={req.id}
                  className={`rounded-xl border p-3.5 space-y-2.5 ${
                    req.status === 'pending' && req.priority === 'urgent'
                      ? 'border-rose-500 bg-rose-500/8'
                      : req.status === 'pending'
                        ? 'border-amber-500/70 bg-amber-500/8'
                        : 'border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[var(--theme-accent-primary)] text-white text-xs font-extrabold font-mono-nums">
                        {t.publicRoomUnit} {req.roomNumber}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold">
                        {isFromStaff ? (
                          <BellRing className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        ) : (
                          getServiceCategoryIcon(req.category, 'w-3.5 h-3.5')
                        )}
                        <span>{req.title || catLabel}</span>
                      </span>
                      {isFromStaff && (
                        <span className="px-2 py-0.5 rounded bg-sky-600 text-white text-[10px] font-bold">
                          {t.gsFromStaffBadge}
                        </span>
                      )}
                      {req.priority === 'urgent' && (
                        <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                          {t.gsPriorityUrgent}
                        </span>
                      )}
                    </div>

                    <span className="text-[11px] font-bold text-[var(--theme-text-muted)] tabular-nums inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatTimeShort(req.createdAtMs)}
                    </span>
                  </div>

                  {req.details && (
                    <p className="text-xs sm:text-sm mb-0 leading-relaxed">{req.details}</p>
                  )}

                  {req.staffReply && !isFromStaff && (
                    <div className="px-3 py-1.5 rounded-lg bg-emerald-600/12 border border-emerald-500/30 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                      {t.gsStaffReplyPrefix} {req.staffReply}
                    </div>
                  )}

                  {req.status !== 'cancelled' && !isFromStaff && (
                    <div className="pt-1 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                      <input
                        type="text"
                        maxLength={300}
                        value={replyDrafts[req.id] ?? ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder={t.gsReplyPh}
                        className="hotel-input flex-1 px-3 py-2 text-xs"
                      />
                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        <button
                          type="button"
                          disabled={isBusy || !String(replyDrafts[req.id] || '').trim()}
                          onClick={() => void handleSendReply(req)}
                          className="btn-grad-primary px-3 py-2 text-xs font-bold disabled:opacity-45"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{t.gsSendReplyBtn}</span>
                        </button>
                        {req.status === 'pending' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateStatus(req, 'in_progress')}
                            className="btn-grad-info px-3 py-2 text-xs font-bold disabled:opacity-45"
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>{t.gsAcceptBtn}</span>
                          </button>
                        )}
                        {req.status !== 'done' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateStatus(req, 'done')}
                            className="btn-grad-success px-3 py-2 text-xs font-bold disabled:opacity-45"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t.gsCompleteBtn}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
