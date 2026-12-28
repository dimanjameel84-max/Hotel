import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BellRing,
  CheckCircle2,
  Clock,
  Coffee,
  DoorOpen,
  Droplets,
  LogOut,
  MessageSquareText,
  MoreHorizontal,
  Send,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  cancelGuestServiceRequest,
  clearGuestPassSession,
  fetchServiceRoomNumbers,
  markGuestTicketReplyRead,
  readGuestPassSession,
  saveGuestPassSession,
  submitGuestServiceRequest,
  subscribeGuestTickets,
  verifyGuestPassById,
  verifyGuestPassByRoomAndCode,
} from '../lib/guestServices';
import { useI18n } from '../lib/i18n';
import { SoundFX } from '../lib/utils';
import type {
  GuestPassRecord,
  ServiceRequestCategory,
  ServiceRequestPriority,
  ServiceRequestRecord,
} from '../types';

interface Props {
  open: boolean;
  hotelId: string;
  hotelName: string;
  fallbackRoomNumbers?: string[];
  onClose: () => void;
}

export function getServiceCategoryLabel(
  cat: ServiceRequestCategory,
  t: Record<string, string>
): string {
  switch (cat) {
    case 'cleaning':
      return t.gsCatCleaning;
    case 'towels':
      return t.gsCatTowels;
    case 'water':
      return t.gsCatWater;
    case 'maintenance':
      return t.gsCatMaintenance;
    case 'food':
      return t.gsCatFood;
    case 'checkout':
      return t.gsCatCheckout;
    default:
      return t.gsCatOther;
  }
}

export function getServiceCategoryIcon(cat: ServiceRequestCategory, cls = 'w-4 h-4') {
  switch (cat) {
    case 'cleaning':
      return <Sparkles className={cls} />;
    case 'towels':
      return <Droplets className={cls} />;
    case 'water':
      return <Coffee className={cls} />;
    case 'maintenance':
      return <Wrench className={cls} />;
    case 'food':
      return <Coffee className={cls} />;
    case 'checkout':
      return <DoorOpen className={cls} />;
    default:
      return <MoreHorizontal className={cls} />;
  }
}

function formatTimeShort(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const GuestServicePortal: React.FC<Props> = ({
  open,
  hotelId,
  hotelName,
  fallbackRoomNumbers = [],
  onClose,
}) => {
  const { t } = useI18n();
  const [pass, setPass] = useState<GuestPassRecord | null>(null);
  const [checkingInitial, setCheckingInitial] = useState(false);
  const [roomOptions, setRoomOptions] = useState<string[]>([]);
  const [roomInput, setRoomInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [verifying, setVerifying] = useState(false);

  // Request form
  const [category, setCategory] = useState<ServiceRequestCategory>('cleaning');
  const [details, setDetails] = useState('');
  const [priority, setPriority] = useState<ServiceRequestPriority>('normal');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Live tickets & notifications
  const [tickets, setTickets] = useState<ServiceRequestRecord[]>([]);
  const [liveReplyAlert, setLiveReplyAlert] = useState<string>('');
  const seenUnreadIdsRef = useRef<Set<string>>(new Set());
  const initialSnapshotDoneRef = useRef(false);

  // Load room numbers list for dropdown and restore any saved room session
  useEffect(() => {
    if (!open || !hotelId) return;
    let cancelled = false;
    setAuthError('');

    const runLoad = async () => {
      const [fetchedRooms] = await Promise.all([fetchServiceRoomNumbers(hotelId)]);
      if (!cancelled) {
        const merged = Array.from(
          new Set(
            [...fetchedRooms, ...fallbackRoomNumbers]
              .map((r) => String(r || '').trim().toUpperCase())
              .filter(Boolean)
          )
        ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
        setRoomOptions(merged);
        setRoomInput((prev) => (prev && merged.includes(prev) ? prev : merged[0] || ''));
      }

      const saved = readGuestPassSession(hotelId);
      if (saved?.id) {
        setCheckingInitial(true);
        const verified = await verifyGuestPassById(hotelId, saved.id);
        if (cancelled) return;
        setCheckingInitial(false);
        if (verified) {
          setPass(verified);
        } else {
          clearGuestPassSession(hotelId);
          setAuthError(t.gsExpiredSessionErr);
        }
      }
    };

    void runLoad();
    return () => {
      cancelled = true;
    };
  }, [open, hotelId, fallbackRoomNumbers, t.gsExpiredSessionErr]);

  // Subscribe to real-time ticket updates for the active room pass
  useEffect(() => {
    if (!open || !hotelId || !pass?.id) {
      setTickets([]);
      return;
    }
    initialSnapshotDoneRef.current = false;
    seenUnreadIdsRef.current = new Set();

    const unsub = subscribeGuestTickets(
      hotelId,
      pass.id,
      (items) => {
        setTickets(items);
        if (!initialSnapshotDoneRef.current) {
          initialSnapshotDoneRef.current = true;
          items.forEach((it) => {
            if (!it.guestReadReply) seenUnreadIdsRef.current.add(it.id);
          });
          return;
        }

        const newlyUnread = items.find(
          (it) => !it.guestReadReply && !seenUnreadIdsRef.current.has(it.id)
        );
        if (newlyUnread) {
          seenUnreadIdsRef.current.add(newlyUnread.id);
          SoundFX.playMessage();
          const msg = newlyUnread.staffReply || newlyUnread.title;
          setLiveReplyAlert(msg);
          window.setTimeout(() => setLiveReplyAlert(''), 7000);
        }
      },
      () => {
        clearGuestPassSession(hotelId);
        setPass(null);
        setTickets([]);
        setAuthError(t.gsExpiredSessionErr);
      }
    );
    return unsub;
  }, [open, hotelId, pass?.id, t.gsExpiredSessionErr]);

  if (!open) return null;

  const handleEnterRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!roomInput.trim() || !codeInput.trim()) {
      setAuthError(t.gsInvalidCodeErr);
      return;
    }
    setVerifying(true);
    try {
      const verified = await verifyGuestPassByRoomAndCode(
        hotelId,
        roomInput.trim(),
        codeInput.trim()
      );
      if (!verified) {
        setAuthError(t.gsInvalidCodeErr);
        return;
      }
      saveGuestPassSession(hotelId, verified);
      setPass(verified);
      setCodeInput('');
      SoundFX.playOperation();
    } catch {
      setAuthError(t.gsInvalidCodeErr);
    } finally {
      setVerifying(false);
    }
  };

  const handleSwitchRoom = () => {
    clearGuestPassSession(hotelId);
    setPass(null);
    setTickets([]);
    setFeedback(null);
    setLiveReplyAlert('');
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pass) return;
    setFeedback(null);
    setSending(true);
    try {
      const title = getServiceCategoryLabel(category, t as unknown as Record<string, string>);
      await submitGuestServiceRequest({
        hotelId,
        pass,
        category,
        title,
        details: details.trim(),
        priority,
      });
      setDetails('');
      setPriority('normal');
      SoundFX.playOperation();
      setFeedback({ type: 'ok', text: t.gsSentSuccessMsg });
    } catch {
      setFeedback({ type: 'err', text: t.gsExpiredSessionErr });
    } finally {
      setSending(false);
    }
  };

  const handleCancelTicket = async (req: ServiceRequestRecord) => {
    if (!pass || req.status !== 'pending' || req.sender !== 'guest') return;
    try {
      await cancelGuestServiceRequest(hotelId, pass.id, req.id);
    } catch {
      // handled gracefully
    }
  };

  const handleMarkRead = (req: ServiceRequestRecord) => {
    if (!pass || req.guestReadReply) return;
    void markGuestTicketReplyRead(hotelId, pass.id, req.id);
  };

  const categories: ServiceRequestCategory[] = [
    'cleaning',
    'towels',
    'water',
    'maintenance',
    'food',
    'checkout',
    'other',
  ];

  const statusBadge = (status: ServiceRequestRecord['status']) => {
    if (status === 'in_progress') {
      return (
        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-600 text-white">
          {t.gsStatusInProgress}
        </span>
      );
    }
    if (status === 'done') {
      return (
        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-600 text-white">
          {t.gsStatusDone}
        </span>
      );
    }
    if (status === 'cancelled') {
      return (
        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-500 text-white">
          {t.gsStatusCancelled}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500 text-slate-950">
        {t.gsStatusPending}
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] shadow-2xl border border-[var(--theme-border-soft)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 [background:var(--theme-banner-grad)] text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BellRing className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <h5 className="font-extrabold text-sm sm:text-base mb-0 truncate">
                {t.gsPortalTitle}
              </h5>
              <div className="text-[11px] text-white/80 truncate">{hotelName}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live reply toast inside portal */}
        {liveReplyAlert && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-2 shadow-md">
            <BellRing className="w-4 h-4 shrink-0 animate-bounce" />
            <span className="truncate flex-1">
              {t.gsNewReplyToast}: {liveReplyAlert}
            </span>
          </div>
        )}

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {checkingInitial ? (
            <div className="py-12 text-center">
              <div className="w-8 h-8 border-4 border-[var(--theme-accent-primary)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs font-bold text-[var(--theme-text-muted)]">{t.syncingData}</p>
            </div>
          ) : !pass ? (
            <form onSubmit={handleEnterRoom} className="space-y-4 max-w-md mx-auto py-3">
              <p className="text-xs sm:text-sm text-[var(--theme-text-muted)] text-center leading-relaxed">
                {t.gsPortalSubtitle}
              </p>

              {authError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">{t.gsRoomNumLabel}</label>
                  <select
                    value={roomInput}
                    onChange={(e) => setRoomInput(e.target.value)}
                    className="hotel-select w-full px-3.5 py-2.5 text-sm font-bold font-mono-nums"
                    dir="ltr"
                  >
                    {roomOptions.length === 0 ? (
                      <option value="">--</option>
                    ) : (
                      roomOptions.map((rn) => (
                        <option key={rn} value={rn}>
                          {rn}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.gsPassCodeLabel}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder={t.gsPassCodePh}
                    maxLength={12}
                    className="hotel-input w-full px-3.5 py-2.5 text-sm uppercase tracking-widest font-mono-nums"
                    dir="ltr"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={verifying || !roomInput}
                className="btn-grad-primary w-full py-3 text-sm font-extrabold min-h-[46px] disabled:opacity-50"
              >
                <BellRing className="w-4 h-4" />
                <span>{verifying ? t.syncingData : t.gsEnterBtn}</span>
              </button>
            </form>
          ) : (
            <>
              {/* Connected room strip */}
              <div className="hotel-subtle-box px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-xs sm:text-sm font-extrabold">
                    {t.gsConnectedBadge}:{' '}
                    <span className="text-[var(--theme-accent-primary)] font-mono-nums">
                      {pass.roomNumber}
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSwitchRoom}
                  className="btn-grad-secondary px-2.5 py-1 text-[11px] font-bold"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t.gsLogoutRoomBtn}</span>
                </button>
              </div>

              {/* Request Form */}
              <form
                onSubmit={handleSubmitRequest}
                className="card-custom p-3.5 sm:p-4 space-y-3 border border-[var(--theme-border-soft)]"
              >
                <h6 className="font-extrabold text-sm text-[var(--theme-accent-primary)] mb-0">
                  {t.gsQuickRequestTitle}
                </h6>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {categories.map((cat) => {
                    const active = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-[11px] font-bold cursor-pointer transition ${
                          active
                            ? 'bg-[var(--theme-accent-primary)] text-white border-[var(--theme-accent-primary)] shadow-sm'
                            : 'bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] border-[var(--theme-border-soft)] hover:border-[var(--theme-accent-primary)]/60'
                        }`}
                      >
                        {getServiceCategoryIcon(cat, 'w-4 h-4')}
                        <span className="leading-tight text-center">
                          {getServiceCategoryLabel(cat, t as unknown as Record<string, string>)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">{t.gsDetailsLabel}</label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder={t.gsDetailsPh}
                    className="hotel-input w-full px-3 py-2 text-xs sm:text-sm"
                  />
                </div>

                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="inline-flex items-center gap-1.5">
                    <span className="text-xs font-bold text-[var(--theme-text-muted)]">
                      {t.gsPriorityLabel}:
                    </span>
                    <button
                      type="button"
                      onClick={() => setPriority('normal')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        priority === 'normal'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-[var(--theme-surface-light)] border-[var(--theme-border-soft)]'
                      }`}
                    >
                      {t.gsPriorityNormal}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPriority('urgent')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        priority === 'urgent'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-[var(--theme-surface-light)] border-[var(--theme-border-soft)]'
                      }`}
                    >
                      {t.gsPriorityUrgent}
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={sending}
                    className="btn-grad-success px-5 py-2.5 text-xs sm:text-sm font-extrabold"
                  >
                    <Send className="w-4 h-4" />
                    <span>{sending ? t.gsSendingBtn : t.gsSendRequestBtn}</span>
                  </button>
                </div>

                {feedback && (
                  <div
                    className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-2 ${
                      feedback.type === 'ok'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                    }`}
                  >
                    {feedback.type === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{feedback.text}</span>
                  </div>
                )}
              </form>

              {/* Requests & Staff Replies Feed */}
              <div className="space-y-2.5">
                <h6 className="font-extrabold text-sm mb-0 flex items-center gap-2">
                  <MessageSquareText className="w-4 h-4 text-[var(--theme-accent-primary)]" />
                  <span>{t.gsMyRequestsTitle}</span>
                </h6>

                {tickets.length === 0 ? (
                  <div className="text-center py-6 text-xs text-[var(--theme-text-muted)] hotel-subtle-box">
                    {t.gsNoRequestsYet}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[300px] overflow-y-auto pe-1">
                    {tickets.map((item) => {
                      const isUnread = !item.guestReadReply;
                      const isFromStaff = item.sender === 'staff';
                      return (
                        <div
                          key={item.id}
                          onClick={() => handleMarkRead(item)}
                          className={`rounded-xl border p-3 text-xs space-y-1.5 transition cursor-pointer ${
                            isUnread
                              ? 'border-emerald-500 bg-emerald-500/10'
                              : isFromStaff
                                ? 'border-sky-500/45 bg-sky-500/8'
                                : 'border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 font-extrabold">
                              {isFromStaff ? (
                                <BellRing className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                              ) : (
                                getServiceCategoryIcon(item.category, 'w-3.5 h-3.5')
                              )}
                              <span>{item.title}</span>
                              {isFromStaff && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white text-[10px] font-bold">
                                  {t.gsFromStaffBadge}
                                </span>
                              )}
                              {item.priority === 'urgent' && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                                  {t.gsPriorityUrgent}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              {statusBadge(item.status)}
                              <span className="text-[10px] text-[var(--theme-text-muted)] tabular-nums inline-flex items-center gap-0.5">
                                <Clock className="w-3 h-3" />
                                {formatTimeShort(item.createdAtMs)}
                              </span>
                            </div>
                          </div>

                          {item.details && (
                            <p className="text-[var(--theme-text-main)] mb-0 leading-relaxed">
                              {item.details}
                            </p>
                          )}

                          {item.staffReply && !isFromStaff && (
                            <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600/12 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 font-bold">
                              {t.gsStaffReplyPrefix} {item.staffReply}
                            </div>
                          )}

                          {item.sender === 'guest' && item.status === 'pending' && (
                            <div className="pt-1 flex justify-end">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleCancelTicket(item);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>{t.gsCancelReqBtn}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
