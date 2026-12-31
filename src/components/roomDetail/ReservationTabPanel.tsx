import React from 'react';
import { ArrowLeftRight, Calendar, Send, Trash2 } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { formatDateWithWeekday } from '../../lib/utils';
import type { PaymentMethod } from '../../types';
import {
  type InlineResErrors,
  RES_PAY_OPTIONS,
} from './helpers';
import {
  InlineFieldError,
  InlinePaymentSelector,
  SummaryMetricCard,
} from './TextOptionControls';

interface ReservationTabPanelProps {
  isMaintenance: boolean;
  isBlocked: boolean;
  isOccupied: boolean;
  hasSavedReservation: boolean;
  pendingConvertReservation: boolean;
  busy: boolean;

  resFromDate: string;
  resToDate: string;
  resCustomerName: string;
  resPhone: string;
  resGuestsCount: string;
  resPrice: string;
  resDeposit: string;
  resPaymentMethod: PaymentMethod;
  resAutoHint: string;

  resNights: number;
  resTotal: number;
  resDepositNum: number;
  resRemaining: number;
  inlineErrors: InlineResErrors;

  onFromDateChange: (val: string) => void;
  onToDateChange: (val: string) => void;
  onCustomerNameChange: (val: string) => void;
  onPhoneChange: (val: string) => void;
  onGuestsCountChange: (val: string) => void;
  onPriceChange: (val: string) => void;
  onDepositChange: (val: string) => void;
  onPaymentMethodChange: (val: PaymentMethod) => void;

  onQuickSaveResEdit: () => void;
  onConvertToStay: () => void;
  onStartConfirmReservation: () => void;
  onOpenSendInvoice: () => void;
  onOpenCancelModal: () => void;
}

export const ReservationTabPanel: React.FC<ReservationTabPanelProps> = ({
  isMaintenance,
  isBlocked,
  isOccupied,
  hasSavedReservation,
  pendingConvertReservation,
  busy,
  resFromDate,
  resToDate,
  resCustomerName,
  resPhone,
  resGuestsCount,
  resPrice,
  resDeposit,
  resPaymentMethod,
  resAutoHint,
  resNights,
  resTotal,
  resDepositNum,
  resRemaining,
  inlineErrors,
  onFromDateChange,
  onToDateChange,
  onCustomerNameChange,
  onPhoneChange,
  onGuestsCountChange,
  onPriceChange,
  onDepositChange,
  onPaymentMethodChange,
  onQuickSaveResEdit,
  onConvertToStay,
  onStartConfirmReservation,
  onOpenSendInvoice,
  onOpenCancelModal,
}) => {
  const { lang, t, trPayment } = useI18n();
  const hasInlineError = Boolean(inlineErrors.deposit);
  const inputCls =
    'hotel-input w-full h-9 px-3 text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed';
  const numInputCls = `${inputCls} tabular-nums`;
  const labelCls = 'block text-xs font-extrabold text-[var(--theme-text-muted)] mb-0.5';

  return (
    <div role="tabpanel" className="space-y-3.5 font-semibold">
      {/* Subtle header bar (saved reservation only) */}
      {hasSavedReservation && (
        <div className="flex flex-wrap items-center justify-end sm:justify-between gap-2 text-xs text-[var(--theme-text-muted)]">
          <span className="hidden sm:inline">{`${t.rmAdvanceResTitle} — ${t.rmResBadge}`}</span>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <button
              type="button"
              disabled={busy || isBlocked || isOccupied || pendingConvertReservation}
              onClick={onConvertToStay}
              className="bg-transparent border-0 p-0 text-xs font-bold text-emerald-700 dark:text-emerald-400 underline underline-offset-4 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{t.rmConvertToStayBtn}</span>
            </button>
            <button
              type="button"
              disabled={busy || isMaintenance || hasInlineError || pendingConvertReservation}
              onClick={onQuickSaveResEdit}
              className="bg-transparent border-0 p-0 text-xs font-bold text-[var(--theme-accent-primary)] underline underline-offset-4 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {t.rmUpdateResBtn}
            </button>
          </div>
        </div>
      )}

      {/* Pending conversion notice inside Reservation tab */}
      {pendingConvertReservation && (
        <div className="rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 px-3.5 py-2 text-xs font-bold text-sky-900 dark:text-sky-100">
          {t.rmConvertPendingBanner}
        </div>
      )}

      {/* Row 1: Customer Name & Mobile */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>{t.rmCustomerNameLabel}</label>
            <input
              type="text"
              list="guest-name-dl"
              disabled={isMaintenance || pendingConvertReservation}
              value={resCustomerName}
              onChange={(e) => onCustomerNameChange(e.target.value)}
              placeholder={t.rmCustomerNameLabel}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>{t.rmMobileLabel}</label>
            <input
              type="tel"
              list="guest-phone-dl"
              disabled={isMaintenance || pendingConvertReservation}
              value={resPhone}
              onChange={(e) => onPhoneChange(e.target.value)}
              placeholder="750XXXXXXX"
              className={inputCls}
            />
          </div>
        </div>

        {resAutoHint && (
          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
            {resAutoHint}
          </div>
        )}
      </div>

      {/* Row 2: Start Date & End Date, Row 3: Guests Count & Read-only Nights */}
      <div className="border-t border-[var(--theme-border-soft)] pt-3 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>{t.rmFromDateLabel}</label>
            <div className="relative">
              <div
                className={`${inputCls} flex items-center justify-between gap-2 tabular-nums ${
                  isMaintenance || pendingConvertReservation ? 'opacity-50 cursor-not-allowed' : ''
                }`}
              >
                <span className="truncate">
                  {resFromDate ? formatDateWithWeekday(resFromDate, lang) : '-'}
                </span>
                <Calendar className="w-4 h-4 text-[var(--theme-text-muted)] shrink-0" />
              </div>
              <input
                type="date"
                aria-label={t.rmFromDateLabel}
                disabled={isMaintenance || pendingConvertReservation}
                value={resFromDate}
                onChange={(e) => onFromDateChange(e.target.value)}
                onClick={(e) => {
                  try {
                    e.currentTarget.showPicker?.();
                  } catch {
                    // ignore unsupported showPicker
                  }
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>{t.rmToDateLabel}</label>
            <div className="relative">
              <div
                className={`${inputCls} flex items-center justify-between gap-2 tabular-nums ${
                  isMaintenance || pendingConvertReservation ? 'opacity-50 cursor-not-allowed' : ''
                }`}
              >
                <span className="truncate">
                  {resToDate ? formatDateWithWeekday(resToDate, lang) : '-'}
                </span>
                <Calendar className="w-4 h-4 text-[var(--theme-text-muted)] shrink-0" />
              </div>
              <input
                type="date"
                aria-label={t.rmToDateLabel}
                disabled={isMaintenance || pendingConvertReservation}
                value={resToDate}
                onChange={(e) => onToDateChange(e.target.value)}
                onClick={(e) => {
                  try {
                    e.currentTarget.showPicker?.();
                  } catch {
                    // ignore unsupported showPicker
                  }
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>{t.rmGuestsCountLabel}</label>
            <input
              type="text"
              inputMode="numeric"
              disabled={isMaintenance || pendingConvertReservation}
              value={resGuestsCount}
              onChange={(e) => onGuestsCountChange(e.target.value)}
              className={numInputCls}
            />
          </div>
          <div>
            <label className={labelCls}>{t.rmNightsLabel}</label>
            <div
              aria-readonly="true"
              className={`${inputCls} flex items-center bg-[var(--app-surface-subtle)] tabular-nums select-none`}
            >
              <span className="truncate">
                {resNights} {t.nightSingle}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Pricing & Deposit */}
      <div className="border-t border-[var(--theme-border-soft)] pt-3 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
          <div>
            <label className={labelCls}>{t.rmNightPriceLabel}</label>
            <input
              type="text"
              inputMode="numeric"
              disabled={isMaintenance || pendingConvertReservation}
              value={resPrice}
              onChange={(e) => onPriceChange(e.target.value)}
              placeholder="0"
              className={numInputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-extrabold text-emerald-700 dark:text-emerald-400 mb-0.5">
              {t.rmDepositLabel}
            </label>
            <input
              type="text"
              inputMode="numeric"
              disabled={isMaintenance || pendingConvertReservation}
              value={resDeposit}
              onChange={(e) => onDepositChange(e.target.value)}
              placeholder="0"
              aria-invalid={Boolean(inlineErrors.deposit)}
              className={`${numInputCls} ${
                inlineErrors.deposit ? 'border-rose-500 focus:border-rose-500' : ''
              }`}
            />
            <InlineFieldError message={inlineErrors.deposit} />
          </div>
        </div>

        {/* Summary Metric: Remaining */}
        <SummaryMetricCard
          label={t.rmRemainingLabel}
          value={`${resRemaining.toLocaleString()} ${t.currencyDinar}`}
          tone={resRemaining > 0 ? 'amber' : 'emerald'}
        />

        <InlinePaymentSelector
          label={t.rmPaymentMethodLabel}
          options={RES_PAY_OPTIONS}
          value={resPaymentMethod}
          onChange={onPaymentMethodChange}
          formatLabel={(m) => trPayment(m)}
          disabled={isMaintenance || pendingConvertReservation}
        />

        {/* Total readout */}
        <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
          <span className="text-xs font-extrabold text-[var(--theme-text-muted)]">
            {t.adminTotalShort} ({t.rmDepositLabel}: {resDepositNum.toLocaleString()} {t.currencyDinar})
          </span>
          <span className="text-lg font-extrabold text-[var(--theme-text-main)] tabular-nums">
            {resTotal.toLocaleString()} {t.currencyDinar}
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="border-t border-[var(--theme-border-soft)] pt-3 flex flex-nowrap sm:flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          {hasSavedReservation && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={onOpenSendInvoice}
                aria-label={t.rmSendInvoiceBtn}
                title={t.rmSendInvoiceBtn}
                className="px-2 sm:px-3 h-9 rounded-xl border border-[var(--theme-border-accent)] bg-transparent text-[var(--theme-text-main)] text-[10.5px] sm:text-xs font-bold inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer hover:bg-[var(--app-surface-subtle)] transition"
              >
                <Send className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">{t.rmSendInvoiceBtn}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onOpenCancelModal}
                className="px-2 sm:px-3 h-9 rounded-xl border border-rose-300 dark:border-rose-800 bg-transparent text-rose-600 dark:text-rose-400 text-[10.5px] sm:text-xs font-bold inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
              >
                <Trash2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span>{t.rmCancelResBtn}</span>
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          disabled={busy || isMaintenance || hasInlineError || pendingConvertReservation}
          onClick={onStartConfirmReservation}
          className="btn-grad-warning px-2 sm:px-4 h-9 text-[10.5px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {t.rmConfirmResBtn}
        </button>
      </div>
    </div>
  );
};
