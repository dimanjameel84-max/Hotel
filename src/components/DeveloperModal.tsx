import React, { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { api, authHelpers } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { extractFriendlyErrorMessage, SoundFX } from '../lib/utils';
import type { AppStateResponse } from '../types';

interface Props {
  open: boolean;
  hotelName?: string;
  onClose: () => void;
  onLicenseUpdated: () => void;
  onStateUpdated?: (next: AppStateResponse) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

export const DeveloperModal: React.FC<Props> = ({
  open,
  onClose,
  onLicenseUpdated,
  showAlert,
}) => {
  const { t, tf, trError } = useI18n();
  const [googleSignedIn, setGoogleSignedIn] = useState(true);
  const [devPass, setDevPass] = useState('');
  const [verified, setVerified] = useState(false);
  const [expiryDate, setExpiryDate] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setVerified(false);
    setDevPass('');
    api
      .getDevStatus()
      .then((s) => {
        setGoogleSignedIn(s.googleSignedIn !== false);
      })
      .catch(() => undefined);
  }, [open]);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setBusy(true);
    try {
      await authHelpers.ensureGoogleSignedIn();
      const s = await api.getDevStatus();
      setGoogleSignedIn(s.googleSignedIn !== false);
    } catch (err) {
      showAlert(t.error, extractFriendlyErrorMessage(err, t.googleSignInErrorMsg), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devPass.trim()) return showAlert(t.notice, t.devWarnEnterPass, 'warn');
    setBusy(true);
    try {
      const res = await api.checkDeveloperAccess(devPass);
      if (res.success) {
        setVerified(true);
        setExpiryDate(res.expiryDate || '');
        setIsActive(res.isActive !== false);
      }
    } catch (err) {
      showAlert(t.devErrVerifyTitle, extractFriendlyErrorMessage(err, t.devErrVerifyMsg), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveExpiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.setDeveloperExpiry({
        newExpiryDate: expiryDate,
        devPassword: devPass,
        isActive,
      });
      SoundFX.playOperation();
      showAlert(t.updated, trError(res.message), 'success');
      onClose();
      onLicenseUpdated();
    } catch (err) {
      showAlert(t.error, extractFriendlyErrorMessage(err, t.devErrSaveMsg), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] flex flex-col rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] shadow-2xl overflow-hidden transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 bg-[#0f172a] text-white shrink-0">
          <div className="flex items-center gap-2 font-bold text-sm">
            <KeyRound className="w-4 h-4 text-amber-400" />
            <span>{t.devModalTitle}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/15 border border-white/30 text-white font-extrabold flex items-center justify-center cursor-pointer"
            aria-label={t.close}
          >
            ×
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {!googleSignedIn ? (
            <div className="space-y-4 text-center">
              <p className="text-xs text-[var(--theme-text-muted)] leading-relaxed">
                {t.devGoogleLead}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="btn-grad-primary w-full min-h-[44px] text-sm font-bold disabled:opacity-60"
              >
                {t.welcomeGoogleBtn}
              </button>
            </div>
          ) : !verified ? (
            <form onSubmit={handleVerify} className="space-y-4">
              <div>
                <label className="block text-xs font-bold mb-1.5">{t.devPassLabel}</label>
                <input
                  type="password"
                  autoFocus
                  value={devPass}
                  onChange={(e) => setDevPass(e.target.value)}
                  className="hotel-input w-full px-3.5 py-2.5 text-sm"
                  placeholder={t.devPassPh}
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="btn-grad-secondary w-full min-h-[44px] text-sm font-bold disabled:opacity-60"
              >
                {t.devVerifyBtn}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSaveExpiry} className="space-y-4">
              <p className="text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-1.5 mb-0">
                <ShieldCheck className="w-4 h-4" />
                <span>{t.devVerifiedOk}</span>
              </p>

              <div className="hotel-subtle-box p-3 text-xs flex items-center justify-between gap-2">
                <span className="font-bold text-[var(--theme-text-muted)]">{t.devCurrentStatus}</span>
                <span
                  className={`px-2.5 py-0.5 rounded-md font-extrabold text-white ${
                    !isActive
                      ? 'bg-rose-600'
                      : expiryDate &&
                          !Number.isNaN(new Date(`${expiryDate}T23:59:59.999`).getTime()) &&
                          Date.now() > new Date(`${expiryDate}T23:59:59.999`).getTime()
                        ? 'bg-amber-600'
                        : 'bg-emerald-600'
                  }`}
                >
                  {!isActive
                    ? t.devStatusStopped
                    : !expiryDate
                      ? t.devStatusOpen
                      : !Number.isNaN(new Date(`${expiryDate}T23:59:59.999`).getTime()) &&
                          Date.now() > new Date(`${expiryDate}T23:59:59.999`).getTime()
                        ? tf('devStatusExpired', { date: expiryDate })
                        : tf('devStatusActiveUntil', { date: expiryDate })}
                </span>
              </div>

              <label className="hotel-subtle-box flex items-center justify-between p-3 cursor-pointer">
                <span className="text-sm font-bold">{t.devEnableSystem}</span>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-5 h-5 accent-emerald-600"
                />
              </label>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-bold">
                    {t.devExpiryOptionalLabel}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsActive(true);
                      setExpiryDate('');
                    }}
                    className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {t.devActivateOpenQuick}
                  </button>
                </div>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="hotel-input w-full px-3.5 py-2.5 text-sm"
                />
                <p className="text-[11px] text-[var(--theme-text-muted)] mt-1 mb-0">
                  {t.devExpiryHint}
                </p>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="btn-grad-success w-full min-h-[44px] text-sm font-bold disabled:opacity-60"
              >
                {t.devSaveUpdateBtn}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
