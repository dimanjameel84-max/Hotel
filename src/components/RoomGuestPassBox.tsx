import React, { useEffect, useState } from 'react';
import { BellRing, Check, ChevronDown, Copy, RefreshCw, Send } from 'lucide-react';
import {
  createOrRotateGuestPass,
  getActiveGuestPassForRoom,
  sendStaffNotificationToRoom,
  syncServiceRoomNumbers,
} from '../lib/guestServices';
import { useI18n } from '../lib/i18n';
import { SoundFX } from '../lib/utils';
import type { GuestPassRecord } from '../types';

interface Props {
  hotelId: string;
  roomId: string;
  roomNumber: string;
  allRoomNumbers: string[];
  actorName: string;
  openRequestsCount: number;
  onOpenRequests: (roomNumber: string) => void;
}

export const RoomGuestPassBox: React.FC<Props> = ({
  hotelId,
  roomId,
  roomNumber,
  allRoomNumbers,
  actorName,
  openRequestsCount,
  onOpenRequests,
}) => {
  const { t, tf } = useI18n();
  const [pass, setPass] = useState<GuestPassRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notifText, setNotifText] = useState('');
  const [notifSent, setNotifSent] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!hotelId || !roomId) return;
    let cancelled = false;
    setLoading(true);
    getActiveGuestPassForRoom(hotelId, roomId)
      .then((found) => {
        if (!cancelled) {
          setPass(found);
          if (found) {
            void syncServiceRoomNumbers(hotelId, allRoomNumbers);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setPass(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hotelId, roomId, allRoomNumbers]);

  const handleCopyCode = async () => {
    if (!pass?.passCode) return;
    try {
      await navigator.clipboard.writeText(pass.passCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const handleCreateOrRotate = async (rotate: boolean) => {
    if (!hotelId || !roomId) return;
    setBusy(true);
    try {
      const nextPass = await createOrRotateGuestPass(hotelId, roomId, roomNumber, rotate);
      setPass(nextPass);
      void syncServiceRoomNumbers(hotelId, allRoomNumbers);
      SoundFX.playOperation();
    } catch {
      // handled gracefully
    } finally {
      setBusy(false);
    }
  };

  const handleSendNotification = async () => {
    const clean = notifText.trim();
    if (!clean || !pass) return;
    setBusy(true);
    try {
      await sendStaffNotificationToRoom({
        hotelId,
        pass,
        title: clean.slice(0, 80),
        details: clean.slice(0, 400),
        handledBy: actorName,
      });
      setNotifText('');
      setNotifSent(true);
      SoundFX.playMessage();
      window.setTimeout(() => setNotifSent(false), 3000);
    } catch {
      // handled gracefully
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--theme-border-soft)] px-3 py-2.5 space-y-2">
      {/* Compact Collapsible Header: Icon + Title + Room code opposite */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="flex-1 min-w-0 flex items-center justify-between gap-2 bg-transparent border-0 p-0 text-start cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-accent-primary)] rounded-md"
        >
          <span className="inline-flex items-center gap-1.5 font-extrabold text-xs text-[var(--theme-accent-primary)] whitespace-nowrap min-w-0">
            <BellRing className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t.gsPassBoxTitle}</span>
          </span>

          <span className="inline-flex items-center gap-1.5 shrink-0">
            {loading ? (
              <span className="text-[11px] text-[var(--theme-text-muted)] font-semibold">
                {t.syncingData}
              </span>
            ) : pass?.passCode ? (
              <span
                className="px-2 py-0.5 rounded-md bg-[var(--app-surface)] border border-[var(--theme-border-soft)] font-mono-nums font-extrabold text-xs tracking-wider text-[var(--theme-accent-primary)]"
                dir="ltr"
              >
                {pass.passCode}
              </span>
            ) : (
              <span className="text-[11px] font-semibold text-[var(--theme-text-muted)]">
                -
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-[var(--theme-text-muted)] transition-transform ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </span>
        </button>

        {openRequestsCount > 0 && (
          <button
            type="button"
            onClick={() => onOpenRequests(roomNumber)}
            className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1 tabular-nums shrink-0"
          >
            <span>{tf('gsRoomBadgeShort', { count: openRequestsCount })}</span>
          </button>
        )}
      </div>

      {/* Expanded Details & Actions */}
      {expanded && (
        <div className="border-t border-[var(--theme-border-soft)] pt-2 space-y-2">
          {loading ? (
            <div className="text-[11px] text-[var(--theme-text-muted)] font-semibold">
              {t.syncingData}
            </div>
          ) : !pass ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCreateOrRotate(false)}
              className="btn-grad-primary px-3 h-8 text-[11px] font-bold"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>{t.gsPassCreateBtn}</span>
            </button>
          ) : (
            <>
              <div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={300}
                    value={notifText}
                    onChange={(e) => setNotifText(e.target.value)}
                    aria-label={t.gsSendNotifTitle}
                    placeholder={`${t.gsSendNotifTitle} — ${t.gsSendNotifPh}`}
                    className="hotel-input flex-1 min-w-0 h-8 px-2.5 text-xs font-semibold"
                  />
                  <button
                    type="button"
                    disabled={busy || !notifText.trim()}
                    onClick={() => void handleSendNotification()}
                    className="btn-grad-primary px-3 h-8 text-xs font-bold shrink-0 disabled:opacity-45"
                  >
                    <Send className="w-3 h-3" />
                    <span>{t.gsSendNotifBtn}</span>
                  </button>
                </div>
                {notifSent && (
                  <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    {t.gsSendNotifSent}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCreateOrRotate(true)}
                  title={t.gsPassRotateHint}
                  className="btn-grad-secondary px-2 h-7 text-[11px] font-bold disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${busy ? 'animate-spin' : ''}`} />
                  <span>{t.gsPassRotateBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="btn-grad-secondary px-2 h-7 text-[11px] font-bold"
                >
                  {copied ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copied ? t.gsPassCopied : t.gsPassCopyCode}</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
};
