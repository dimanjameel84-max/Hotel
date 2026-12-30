import React from 'react';
import { ArrowLeftRight, Calendar, Check, Receipt } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { formatDateWithWeekday } from '../../lib/utils';
import type { PaymentMethod, RoomData } from '../../types';
import { RoomGuestPassBox } from '../RoomGuestPassBox';
import {
  buildNightOptions,
  type InlineStayErrors,
  normalizeNightsCount,
  STAY_PAY_OPTIONS,
} from './helpers';
import {
  InlineFieldError,
  InlinePaymentSelector,
  SummaryMetricCard,
} from './TextOptionControls';

interface StayTabPanelProps {
  room: RoomData;
  hotelId: string;
  allRoomNumbersList: string[];
  actorName: string;
  openServiceRequestsCount: number;
  onOpenServiceRequests?: (roomNumber: string) => void;
  isOccupied: boolean;
  isBlocked: boolean;
  isCompanyLocked: boolean;
  busy: boolean;
  pendingConvertReservation: boolean;
  onCancelPendingConvert: () => void;

  guestName: string;
  phone: string;
  companyName: string;
  fromDate: string;
  toDate: string;
  guestsCount: string;
  groupPersonPrice: string;
  price: string;
  discountInput: string;
  paidAmount: string;
  paymentMethod: PaymentMethod;
  notes: string;
  stayAutoHint: string;

  nights: number;
  pricing: {
    nights: number;
    guestsCount: number;
    personPrice: number;
    nightlyRate: number;
    grossTotal: number;
    discountAmount: number;
    finalTotal: number;
    paidAmount: number;
    remainingAmount: number;
  };
  inlineErrors: InlineStayErrors;

  onGuestNameChange: (val: string) => void;
  onPhoneChange: (val: string) => void;
  onCompanyChange: (val: string) => void;
  onFromDateChange: (val: string) => void;
  onNightsChange: (val: number) => void;
  onGuestsCountChange: (val: string) => void;
  onGroupPersonPriceChange: (val: string) => void;
  onPriceChange: (val: string) => void;
  onDiscountChange: (val: string) => void;
  onPaidChange: (val: string) => void;
  onPaymentMethodChange: (val: PaymentMethod) => void;
  onNotesChange: (val: string) => void;

  onQuickSaveGuestEdit: () => void;
  onOpenPaymentReceipt: () => void;
  onStartCheckout: () => void;
  onStartCheckin: () => void;
}

export const StayTabPanel: React.FC<StayTabPanelProps> = ({
  room,
  hotelId,
  allRoomNumbersList,
  actorName,
  openServiceRequestsCount,
  onOpenServiceRequests,
  isOccupied,
  isBlocked,
  isCompanyLocked,
  busy,
  pendingConvertReservation,
  onCancelPendingConvert,
  guestName,
  phone,
  companyName,
  fromDate,
  toDate,
  guestsCount,
  groupPersonPrice,
  price,
  discountInput,
  paidAmount,
  paymentMethod,
  notes,
  stayAutoHint,
  nights,
  pricing,
  inlineErrors,
  onGuestNameChange,
  onPhoneChange,
  onCompanyChange,
  onFromDateChange,
  onNightsChange,
  onGuestsCountChange,
  onGroupPersonPriceChange,
  onPriceChange,
  onDiscountChange,
  onPaidChange,
  onPaymentMethodChange,
  onNotesChange,
  onQuickSaveGuestEdit,
  onOpenPaymentReceipt,
  onStartCheckout,
  onStartCheckin,
}) => {
  const { lang, t, tf, trPayment } = useI18n();
  const hasInlineError = Boolean(inlineErrors.discount || inlineErrors.paid);
  const selectedNights = normalizeNightsCount(nights, 1);
  const nightOptions = buildNightOptions(selectedNights, 30);
  const inputCls =
    'hotel-input w-full h-9 px-3 text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed';
  const numInputCls = `${inputCls} tabular-nums`;
  const labelCls = 'block text-xs font-extrabold text-[var(--theme-text-muted)] mb-0.5';

  return (
    <div role="tabpanel" className="space-y-3.5 font-semibold">
      {/* Pending reservation transfer notice */}
      {pendingConvertReservation && (
        <div className="rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-900 dark:text-sky-100">
          <div className="flex items-center gap-2 font-bold min-w-0">
            <ArrowLeftRight className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>{t.rmConvertPendingBanner}</span>
          </div>
          <button
            type="button"
            onClick={onCancelPendingConvert}
            className="bg-transparent border-0 p-0 text-xs font-bold text-rose-600 dark:text-rose-400 underline underline-offset-4 cursor-pointer whitespace-nowrap"
          >
            {t.rmCancelConvertBtn}
          </button>
        </div>
      )}

      {/* Subtle role hint (occupied room only) */}
      {isOccupied && (
        <div className="flex flex-wrap items-center justify-end sm:justify-between gap-2 text-xs text-[var(--theme-text-muted)]">
          <span className="hidden sm:inline">{t.rmStayHintOccupied}</span>
          <button
            type="button"
            disabled={busy || isBlocked || hasInlineError}
            onClick={onQuickSaveGuestEdit}
            className="bg-transparent border-0 p-0 text-xs font-bold text-[var(--theme-accent-primary)] underline underline-offset-4 hover:opacity-80 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            {t.rmUpdateGuestBtn}
          </button>
        </div>
      )}

      {/* Guest Info */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>{t.rmGuestNameLabel}</label>
            <input
              type="text"
              list="guest-name-dl"
              disabled={isBlocked}
              value={guestName}
              onChange={(e) => onGuestNameChange(e.target.value)}
              placeholder={t.rmGuestNamePh}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>{t.rmMobileLabel}</label>
            <input
              type="tel"
              list="guest-phone-dl"
              disabled={isBlocked}
              value={phone}
              onChange={(e) => onPhoneChange(e.target.value)}
              placeholder="750XXXXXXX"
              className={inputCls}
            />
          </div>
        </div>

        {stayAutoHint && (
          <div className="text-[11px] font-bold text-[var(--theme-accent-primary)] -mt-1.5">
            {stayAutoHint}
          </div>
        )}

        <div>
          <label className={labelCls}>{t.rmCompanyGroupLabel}</label>
          <input
            type="text"
            list="company-list-dl"
            disabled={isBlocked}
            value={companyName}
            onChange={(e) => onCompanyChange(e.target.value)}
            placeholder={t.rmCompanyPh}
            className={inputCls}
          />
          {isCompanyLocked && (
            <p className="text-[11px] font-bold text-sky-700 dark:text-sky-400 mt-1 mb-0">
              {t.rmCompanyHint}
            </p>
          )}
        </div>
      </div>

      {/* Nights, Guests & Dates */}
      <div className="border-t border-[var(--theme-border-soft)] pt-3 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>{t.rmNightsLabel}</label>
            <select
              disabled={isBlocked}
              value={String(selectedNights)}
              onChange={(e) => onNightsChange(normalizeNightsCount(e.target.value, 1))}
              className="hotel-select w-full h-9 px-3 text-sm font-bold tabular-nums disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {nightOptions.map((n) => (
                <option key={n} value={String(n)}>
                  {n} {t.nightSingle}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>{t.rmGuestsCountLabel}</label>
            <input
              type="text"
              inputMode="numeric"
              disabled={isBlocked}
              value={guestsCount}
              onChange={(e) => onGuestsCountChange(e.target.value)}
              className={numInputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>{t.rmFromLabel}</label>
            <div className="relative">
              <div
                className={`${inputCls} flex items-center justify-between gap-2 tabular-nums ${
                  isBlocked ? 'opacity-50 cursor-not-allowed' : ''
                }`}
              >
                <span className="truncate">
                  {fromDate ? formatDateWithWeekday(fromDate, lang) : '-'}
                </span>
                <Calendar className="w-4 h-4 text-[var(--theme-text-muted)] shrink-0" />
              </div>
              <input
                type="date"
                aria-label={t.rmFromLabel}
                disabled={isBlocked}
                value={fromDate}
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
            <label className={labelCls}>{t.rmToLabel}</label>
            <div
              aria-readonly="true"
              className={`${inputCls} flex items-center bg-[var(--app-surface-subtle)] tabular-nums select-none`}
            >
              <span className="truncate">
                {toDate ? formatDateWithWeekday(toDate, lang) : '-'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Pricing & Payments */}
      <div className="border-t border-[var(--theme-border-soft)] pt-3 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {isCompanyLocked && (
            <div>
              <label className="block text-xs font-extrabold text-[var(--theme-accent-primary)] mb-0.5">
                {t.rmGroupPersonPriceLabel}
              </label>
              <input
                type="text"
                inputMode="numeric"
                disabled={isBlocked}
                value={groupPersonPrice}
                onChange={(e) => onGroupPersonPriceChange(e.target.value)}
                placeholder="0"
                className={numInputCls}
              />
            </div>
          )}

          <div>
            <label className={labelCls}>
              {isCompanyLocked ? t.rmRoomNightCalcLabel : t.rmNightPriceLabel}
            </label>
            <input
              type="text"
              inputMode="numeric"
              readOnly={isCompanyLocked}
              disabled={isBlocked}
              value={isCompanyLocked ? String(pricing.nightlyRate || 0) : price}
              onChange={(e) => onPriceChange(e.target.value)}
              placeholder="0"
              className={`${numInputCls} ${isCompanyLocked ? 'bg-[var(--app-surface-subtle)]' : ''}`}
            />
          </div>

          {!isCompanyLocked && (
            <div>
              <label className={labelCls}>
                {t.rmDiscountLabel} ({t.currencyIqd})
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={isBlocked}
                  value={discountInput}
                  onChange={(e) => onDiscountChange(e.target.value)}
                  placeholder="0"
                  aria-invalid={Boolean(inlineErrors.discount)}
                  className={`${numInputCls} pe-12 ${
                    inlineErrors.discount ? 'border-rose-500 focus:border-rose-500' : ''
                  }`}
                />
                <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[var(--theme-text-muted)]">
                  {t.currencyIqd}
                </span>
              </div>
              <InlineFieldError message={inlineErrors.discount} />
            </div>
          )}
        </div>

        {!isCompanyLocked && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <div>
                <label className="block text-xs font-extrabold text-emerald-700 dark:text-emerald-400 mb-0.5">
                  {t.rmPaidLabel}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={isBlocked}
                  value={paidAmount}
                  onChange={(e) => onPaidChange(e.target.value)}
                  placeholder="0"
                  aria-invalid={Boolean(inlineErrors.paid)}
                  className={`${numInputCls} ${
                    inlineErrors.paid ? 'border-rose-500 focus:border-rose-500' : ''
                  }`}
                />
                <InlineFieldError message={inlineErrors.paid} />
              </div>

              <div className="sm:pt-[18px]">
                <SummaryMetricCard
                  label={t.rmRemainingLabel}
                  value={`${pricing.remainingAmount.toLocaleString()} ${t.currencyDinar}`}
                  tone={pricing.remainingAmount > 0 ? 'rose' : 'emerald'}
                />
              </div>
            </div>

            <InlinePaymentSelector
              label={t.rmPaymentMethodLabel}
              options={STAY_PAY_OPTIONS}
              value={paymentMethod}
              onChange={onPaymentMethodChange}
              formatLabel={(m) => trPayment(m)}
              disabled={isBlocked}
            />
          </>
        )}

        {/* Calm total readout */}
        <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
          <span className="text-xs font-extrabold text-[var(--theme-text-muted)]">
            {t.rmTotalDueLabel}
          </span>
          <div className="flex items-baseline gap-2.5 flex-wrap">
            {!isCompanyLocked && pricing.discountAmount > 0 && (
              <span className="text-[11px] font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                {tf('rmDiscountBadge', { amt: pricing.discountAmount.toLocaleString() })}
              </span>
            )}
            <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {pricing.finalTotal.toLocaleString()} {t.currencyDinar}
            </span>
          </div>
        </div>
        {isCompanyLocked && pricing.personPrice > 0 && (
          <div className="text-[11px] text-[var(--theme-text-muted)] font-bold tabular-nums -mt-2">
            {tf('rmGroupCalcLine', {
              guests: pricing.guestsCount,
              rate: pricing.personPrice.toLocaleString(),
              nights: pricing.nights,
            })}
          </div>
        )}
      </div>

      {/* Notes */}
      <div>
        <label className={labelCls}>{t.rmNotesLabel}</label>
        <textarea
          rows={2}
          disabled={isBlocked}
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder={t.rmNotesPh}
          className="hotel-input w-full px-3 py-2 text-sm font-bold disabled:opacity-50"
        />
      </div>

      {/* Occupied Room Guest Service & Live Notifications */}
      {isOccupied && hotelId && (
        <div className="pt-1">
          <RoomGuestPassBox
            hotelId={hotelId}
            roomId={room.id}
            roomNumber={room.number}
            allRoomNumbers={allRoomNumbersList}
            actorName={actorName}
            openRequestsCount={openServiceRequestsCount}
            onOpenRequests={(rmNum) => {
              if (onOpenServiceRequests) onOpenServiceRequests(rmNum);
            }}
          />
        </div>
      )}

      {/* Actions */}
      <div className="border-t border-[var(--theme-border-soft)] pt-3 flex flex-nowrap sm:flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          {isOccupied && (
            <button
              type="button"
              disabled={busy}
              onClick={onStartCheckout}
              className="btn-grad-success px-2 sm:px-4 h-9 text-[10.5px] sm:text-xs font-extrabold whitespace-nowrap shrink-0"
            >
              {t.rmCheckoutSettleBtn}
            </button>
          )}
          {!isBlocked && !isCompanyLocked && (pricing.paidAmount > 0 || isOccupied) && (
            <button
              type="button"
              disabled={busy}
              onClick={onOpenPaymentReceipt}
              className="px-2 sm:px-3 h-9 rounded-xl border border-[var(--theme-border-accent)] bg-transparent text-[var(--theme-text-main)] text-[10.5px] sm:text-xs font-bold inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer hover:bg-[var(--app-surface-subtle)] transition"
            >
              <Receipt className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{t.rmPaymentReceiptBtn}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={busy || isBlocked || hasInlineError}
          onClick={onStartCheckin}
          className="btn-grad-primary px-2 sm:px-4 h-9 text-[10.5px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>{isOccupied ? t.rmApproveExtendBtn : t.rmApproveCheckinBtn}</span>
        </button>
      </div>
    </div>
  );
};
