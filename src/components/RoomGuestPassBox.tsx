import React, { useEffect, useState } from 'react';
import { BellRing, Check, Copy, RefreshCw, Send } from 'lucide-react';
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
    <section className="hotel-subtle-box p-3.5 space-y-3 border border-[var(--theme-accent-primary)]/35">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 font-extrabold text-sm text-[var(--theme-accent-primary)]">
          <BellRing className="w-4 h-4 shrink-0" />
          <span>{t.gsPassBoxTitle}</span>
        </div>
        {openRequestsCount > 0 && (
          <button
            type="button"
            onClick={() => onOpenRequests(roomNumber)}
            className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1 tabular-nums"
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>{tf('gsRoomBadgeShort', { count: openRequestsCount })}</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="text-xs text-[var(--theme-text-muted)] font-bold">{t.syncingData}</div>
      ) : !pass ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleCreateOrRotate(false)}
          className="btn-grad-primary px-4 py-2 text-xs font-extrabold w-full sm:w-auto"
        >
          <BellRing className="w-4 h-4" />
          <span>{t.gsPassCreateBtn}</span>
        </button>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[var(--theme-text-muted)]">
                {t.gsPassCodeDisplay}
              </span>
              <span
                className="px-3 py-1 rounded-lg bg-[var(--app-surface)] border border-[var(--theme-border-soft)] font-mono-nums font-extrabold text-sm tracking-widest text-[var(--theme-accent-primary)]"
                dir="ltr"
              >
                {pass.passCode}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="btn-grad-secondary px-2.5 py-1.5 text-[11px] font-bold"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? t.gsPassCopied : t.gsPassCopyCode}</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateOrRotate(true)}
                title={t.gsPassRotateHint}
                className="btn-grad-secondary px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                <span>{t.gsPassRotateBtn}</span>
              </button>
            </div>
          </div>

          <div className="border-t border-[var(--theme-border-soft)] pt-2.5 space-y-1.5">
            <label className="block text-[11px] font-bold text-[var(--theme-text-muted)]">
              {t.gsSendNotifTitle}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={300}
                value={notifText}
                onChange={(e) => setNotifText(e.target.value)}
                placeholder={t.gsSendNotifPh}
                className="hotel-input flex-1 px-3 py-2 text-xs"
              />
              <button
                type="button"
                disabled={busy || !notifText.trim()}
                onClick={() => void handleSendNotification()}
                className="btn-grad-primary px-3 py-2 text-xs font-bold shrink-0 disabled:opacity-45"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t.gsSendNotifBtn}</span>
              </button>
            </div>
            {notifSent && (
              <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                {t.gsSendNotifSent}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
};
