import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api, authHelpers } from '../lib/api';
import { useI18n } from '../lib/i18n';
import {
  LICENSE_DURATION_OPTIONS,
  computeLicenseExpiryDate,
  isLicenseExpiredByDate,
  isLifetimeLicense,
  type LicenseDurationOption,
} from '../lib/licenseDuration';
import { extractFriendlyErrorMessage, SoundFX } from '../lib/utils';
import type { AppStateResponse } from '../types';
import { GoogleLogoIcon } from './ShellComponents';

interface Props {
  open: boolean;
  hotelId?: string;
  hotelName?: string;
  onClose: () => void;
  onLicenseUpdated: () => void;
  onStateUpdated?: (next: AppStateResponse) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

export const DeveloperModal: React.FC<Props> = ({
  open,
  hotelId,
  hotelName,
  onClose,
  onLicenseUpdated,
  showAlert,
}) => {
  const { t, tf, trError } = useI18n();
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [googleSignedIn, setGoogleSignedIn] = useState(false);
  const [isDeveloper, setIsDeveloper] = useState(false);
  const [signedEmail, setSignedEmail] = useState('');
  const [targetHotelId, setTargetHotelId] = useState(hotelId || '');
  const [targetHotelName, setTargetHotelName] = useState(hotelName || '');
  const [verified, setVerified] = useState(false);
  const [expiryDate, setExpiryDate] = useState('');
  const [selectedDuration, setSelectedDuration] = useState<LicenseDurationOption | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadDeveloperLicense = useCallback(async () => {
    setLoadingStatus(true);
    setVerified(false);
    try {
      const s = await api.getDevStatus();
      setGoogleSignedIn(Boolean(s.googleSignedIn));
      setIsDeveloper(Boolean(s.isDeveloper));
      setSignedEmail(s.email || '');
      if (s.googleSignedIn && s.isDeveloper) {
        const res = await api.checkDeveloperAccess();
        if (res.success) {
          setVerified(true);
          setTargetHotelId(res.hotelId || hotelId || '');
          setTargetHotelName(res.hotelName || hotelName || '');
          const loadedExpiry = res.expiryDate || '';
          const loadedActive = res.isActive !== false;
          setExpiryDate(loadedExpiry);
          setIsActive(loadedActive);
          setSelectedDuration(isLifetimeLicense(loadedActive, loadedExpiry) ? 'lifetime' : null);
        }
      }
    } catch {
      setVerified(false);
    } finally {
      setLoadingStatus(false);
    }
  }, [hotelId, hotelName]);

  useEffect(() => {
    if (!open) return;
    setTargetHotelId(hotelId || '');
    setTargetHotelName(hotelName || '');
    loadDeveloperLicense();
  }, [open, hotelId, hotelName, loadDeveloperLicense]);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setBusy(true);
    try {
      await authHelpers.ensureGoogleSignedIn();
      await loadDeveloperLicense();
    } catch (err) {
      showAlert(t.error, extractFriendlyErrorMessage(err, t.googleSignInErrorMsg), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchDeveloperAccount = async () => {
    setBusy(true);
    try {
      await authHelpers.switchDeveloperGoogleAccount();
      await loadDeveloperLicense();
    } catch (err) {
      showAlert(t.error, extractFriendlyErrorMessage(err, t.googleSignInErrorMsg), 'error');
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

  const resolvedHotelId = targetHotelId || hotelId || '';
  const resolvedHotelName = targetHotelName || hotelName || '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] flex flex-col rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] shadow-2xl overflow-hidden transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 [background:var(--theme-banner-grad)] text-white shrink-0">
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
          {resolvedHotelId && (
            <div className="hotel-subtle-box p-3 text-xs space-y-1">
              <div className="font-bold text-[var(--theme-text-muted)]">
                {t.devTargetHotelLabel}
              </div>
              {resolvedHotelName && (
                <div className="font-extrabold text-sm text-[var(--theme-text-main)]">
                  {resolvedHotelName}
                </div>
              )}
              <div className="font-mono-nums text-[11px] text-[var(--theme-text-muted)] truncate" dir="ltr">
                {resolvedHotelId}
              </div>
            </div>
          )}

          {loadingStatus ? (
            <div className="py-6 text-center">
              <div className="w-8 h-8 border-4 border-[var(--theme-accent-primary)] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <p className="text-xs font-bold text-[var(--theme-text-muted)] mb-0">{t.loading}</p>
            </div>
          ) : !googleSignedIn ? (
            <div className="space-y-4 text-center">
              <p className="text-xs text-[var(--theme-text-muted)] leading-relaxed">
                {t.devGoogleLead}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="btn-grad-primary w-full min-h-[44px] text-sm font-bold disabled:opacity-60 inline-flex items-center justify-center gap-2.5"
              >
                <GoogleLogoIcon className="w-5 h-5" />
                <span>{t.welcomeGoogleBtn}</span>
              </button>
            </div>
          ) : !isDeveloper ? (
            <div className="space-y-4 text-center">
              <ShieldAlert className="w-9 h-9 text-amber-500 mx-auto" />
              {signedEmail && (
                <div className="text-xs">
                  <span className="text-[var(--theme-text-muted)]">{t.devSignedInAs} </span>
                  <span className="font-bold font-mono-nums" dir="ltr">
                    {signedEmail}
                  </span>
                </div>
              )}
              <p className="text-xs text-rose-600 dark:text-rose-400 font-bold leading-relaxed">
                {t.devUnauthorizedLead}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleSwitchDeveloperAccount}
                className="btn-grad-primary w-full min-h-[44px] text-sm font-bold disabled:opacity-60 inline-flex items-center justify-center gap-2.5"
              >
                <GoogleLogoIcon className="w-5 h-5" />
                <span>{t.devSwitchAccountBtn}</span>
              </button>
            </div>
          ) : !verified ? (
            <div className="space-y-3 text-center">
              <p className="text-xs text-[var(--theme-text-muted)] leading-relaxed">
                {t.devNoHotelSelected}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleSwitchDeveloperAccount}
                className="btn-grad-secondary w-full min-h-[42px] text-xs font-bold disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                <GoogleLogoIcon className="w-4 h-4" />
                <span>{t.devSwitchAccountBtn}</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSaveExpiry} className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-1.5 mb-0">
                  <ShieldCheck className="w-4 h-4" />
                  <span>{t.devVerifiedOk}</span>
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSwitchDeveloperAccount}
                  className="text-[11px] font-bold text-[var(--theme-accent-primary)] hover:underline cursor-pointer"
                >
                  {t.devSwitchAccountBtn}
                </button>
              </div>

              <div className="hotel-subtle-box p-3 text-xs flex items-center justify-between gap-2">
                <span className="font-bold text-[var(--theme-text-muted)]">{t.devCurrentStatus}</span>
                <span
                  className={`px-2.5 py-0.5 rounded-md font-extrabold text-white ${
                    !isActive
                      ? 'bg-rose-600'
                      : isLicenseExpiredByDate(expiryDate)
                        ? 'bg-amber-600'
                        : 'bg-emerald-600'
                  }`}
                >
                  {!isActive
                    ? t.devStatusStopped
                    : isLifetimeLicense(isActive, expiryDate)
                      ? `${t.devStatusOpen} ∞`
                      : isLicenseExpiredByDate(expiryDate)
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
                <label className="block text-xs font-bold mb-1.5">
                  {t.devDurationLabel}
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {LICENSE_DURATION_OPTIONS.map((opt) => {
                    const label =
                      opt === '6m'
                        ? t.devDuration6m
                        : opt === '1y'
                          ? t.devDuration1y
                          : opt === '2y'
                            ? t.devDuration2y
                            : opt === '3y'
                              ? t.devDuration3y
                              : `${t.devDurationLifetime} ∞`;
                    const isSelected = isActive && selectedDuration === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setIsActive(true);
                          setSelectedDuration(opt);
                          setExpiryDate(computeLicenseExpiryDate(opt));
                        }}
                        className={`px-2 py-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] border-[var(--theme-border-soft)] hover:border-emerald-500/60'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-bold">
                    {t.devExpiryOptionalLabel}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsActive(true);
                      setSelectedDuration('lifetime');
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
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setExpiryDate(nextVal);
                    setSelectedDuration(nextVal ? null : isActive ? 'lifetime' : null);
                  }}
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
