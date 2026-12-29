import React from 'react';
import { AlertTriangle, Printer, Receipt, Send, ShieldCheck, Trash2, X } from 'lucide-react';
import { type AppLanguage, getI18nForLang, useI18n } from '../../lib/i18n';
import { captureStructuredReceiptToPngAndShare } from '../../lib/utils';
import type { EmployeePublic, HotelBrandInfo, RoomData } from '../../types';
import { type PrintPayload, UnifiedPrintHeader } from '../PrintSheet';
import { DocumentLangSelector, ProgramIconImg } from '../ShellComponents';

interface SubModalsProps {
  room: RoomData;
  brand: HotelBrandInfo;
  employees: EmployeePublic[];
  docLang: AppLanguage;
  onDocLangChange: (lang: AppLanguage) => void;
  phone: string;
  busy: boolean;

  // Payment Receipt
  showReceiptModal: boolean;
  receiptSerial: string;
  receiptRows: Array<{ label: string; value: string }>;
  onCloseReceiptModal: () => void;
  onPrint: (payload: PrintPayload) => void;

  // Date Conflict
  showDateConflictModal: boolean;
  canTransferGuest?: boolean;
  canTransferReservation?: boolean;
  onTransferGuest?: () => void;
  onTransferReservation?: () => void;
  onCloseDateConflict: () => void;
  onSkipDateConflict: () => void;

  // Extend Pay
  showExtendPayModal: boolean;
  pendingExtendPayAmount: number;
  onCloseExtendPay: () => void;
  onExtendPayNow: () => void;
  onExtendPayLater: () => void;

  // Actor PIN Verify
  authAction: 'checkin' | 'extend_pay' | 'settle_checkout' | 'reservation' | null;
  authUser: string;
  authPass: string;
  onAuthUserChange: (val: string) => void;
  onAuthPassChange: (val: string) => void;
  onCloseAuthModal: () => void;
  onSubmitAuth: (e: React.FormEvent) => void;

  // Existing Reservation Send Language
  showResSendLangModal: boolean;
  onCloseResSendLangModal: () => void;
  onSendExistingReservationNotice: () => void;

  // Ask Send Reservation Invoice on Confirm
  showAskInvoiceModal: boolean;
  onCloseAskInvoiceModal: () => void;
  onFinalizeReservation: (sendInvoice: boolean) => void;

  // Checkout Invoice Preview & Export
  showPrintChoiceModal: boolean;
  checkoutSerial: string;
  checkoutLatePenalty: string;
  checkoutFines: string;
  checkoutInvoiceRows: Array<{ label: string; value: string }>;
  onCheckoutLatePenaltyChange: (val: string) => void;
  onCheckoutFinesChange: (val: string) => void;
  onClosePrintChoiceModal: () => void;
  onFinalizeCheckout: (mode: 'none' | 'print' | 'whatsapp') => void;

  // Cancel Reservation Confirm
  showCancelResModal: boolean;
  onCloseCancelResModal: () => void;
  onConfirmCancelReservation: () => void;

  // Unsaved Changes Confirm
  showUnsavedModal: boolean;
  onContinueWorking: () => void;
  onDiscardAndClose: () => void;
}

export const RoomDetailSubModals: React.FC<SubModalsProps> = ({
  room,
  brand,
  employees,
  docLang,
  onDocLangChange,
  phone,
  busy,
  showReceiptModal,
  receiptSerial,
  receiptRows,
  onCloseReceiptModal,
  onPrint,
  showDateConflictModal,
  canTransferGuest = false,
  canTransferReservation = false,
  onTransferGuest,
  onTransferReservation,
  onCloseDateConflict,
  onSkipDateConflict,
  showExtendPayModal,
  pendingExtendPayAmount,
  onCloseExtendPay,
  onExtendPayNow,
  onExtendPayLater,
  authAction,
  authUser,
  authPass,
  onAuthUserChange,
  onAuthPassChange,
  onCloseAuthModal,
  onSubmitAuth,
  showResSendLangModal,
  onCloseResSendLangModal,
  onSendExistingReservationNotice,
  showAskInvoiceModal,
  onCloseAskInvoiceModal,
  onFinalizeReservation,
  showPrintChoiceModal,
  checkoutSerial,
  checkoutLatePenalty,
  checkoutFines,
  checkoutInvoiceRows,
  onCheckoutLatePenaltyChange,
  onCheckoutFinesChange,
  onClosePrintChoiceModal,
  onFinalizeCheckout,
  showCancelResModal,
  onCloseCancelResModal,
  onConfirmCancelReservation,
  showUnsavedModal,
  onContinueWorking,
  onDiscardAndClose,
}) => {
  const { t, tf } = useI18n();
  const docI18n = getI18nForLang(docLang);

  return (
    <>
      {/* Payment Receipt Modal */}
      {showReceiptModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={onCloseReceiptModal}
        >
          <div
            className="w-full max-w-lg rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="btn-grad-success rounded-none flex items-center justify-between px-5 py-3.5 text-white">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <Receipt className="w-4 h-4" />
                <span>{t.rmReceiptModalTitle}</span>
              </div>
              <button
                type="button"
                onClick={onCloseReceiptModal}
                className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 pt-3">
              <DocumentLangSelector value={docLang} onChange={onDocLangChange} compact />
            </div>

            <div className="p-3 sm:p-4 overflow-y-auto">
              <div dir={docI18n.dir} lang={docLang} className="invoice-capture-card">
                <UnifiedPrintHeader
                  lang={docLang}
                  brand={brand}
                  title={docI18n.t.rmReceiptModalTitle}
                  serial={receiptSerial}
                  compact
                />
                <div className="divide-y divide-dotted divide-slate-300 text-xs">
                  {receiptRows.map((row) => (
                    <div key={row.label} className="flex justify-between items-baseline py-1.5 gap-3">
                      <span className="font-bold text-slate-600 shrink-0">{row.label}</span>
                      <span className="font-extrabold text-slate-900 text-end break-words min-w-0 tabular-nums">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="text-center border-t border-slate-200 mt-3 pt-2 text-[11px] text-slate-500 space-y-1">
                  <ProgramIconImg brand={brand} className="program-footer-icon mx-auto" showSupportPhone />
                  <div>
                    {new Date().toLocaleDateString(docI18n.dateLocale)} -{' '}
                    {new Date().toLocaleTimeString(docI18n.dateLocale, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 p-4 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
              <button
                type="button"
                onClick={onCloseReceiptModal}
                className="btn-grad-secondary h-10 text-xs"
              >
                {t.close}
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  captureStructuredReceiptToPngAndShare({
                    brand,
                    lang: docLang,
                    title: docI18n.t.rmReceiptModalTitle,
                    serial: receiptSerial,
                    rows: receiptRows,
                    footerText: `${now.toLocaleDateString(docI18n.dateLocale)} - ${now.toLocaleTimeString(
                      docI18n.dateLocale,
                      { hour: '2-digit', minute: '2-digit' }
                    )}`,
                    showHeaderQrs: true,
                    fileName: `receipt-room-${room.number}.png`,
                    whatsappPhone: phone,
                  });
                }}
                className="btn-grad-success h-10 text-xs"
              >
                <Send className="w-4 h-4" />
                <span>{t.rmSendWhatsappBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  onCloseReceiptModal();
                  onPrint({
                    kind: 'payment_receipt',
                    lang: docLang,
                    brand,
                    title: docI18n.t.rmReceiptModalTitle,
                    serial: receiptSerial,
                    printedAt: `${now.toLocaleDateString(docI18n.dateLocale)} - ${now.toLocaleTimeString(
                      docI18n.dateLocale,
                      { hour: '2-digit', minute: '2-digit' }
                    )}`,
                    rows: receiptRows,
                  });
                }}
                className="btn-grad-primary h-10 text-xs"
              >
                <Printer className="w-4 h-4" />
                <span>{t.rmPrintReceiptBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Date Conflict Skip Modal */}
      {showDateConflictModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl">
            <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
            <h4 className="font-extrabold text-base">{t.rmConflictHeading}</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">{t.rmConflictBody}</p>
            {(canTransferReservation || canTransferGuest) && (
              <div
                className={`grid gap-2.5 ${
                  canTransferReservation && canTransferGuest ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {canTransferReservation && onTransferReservation && (
                  <button
                    type="button"
                    onClick={onTransferReservation}
                    className="btn-grad-warning h-10 text-xs"
                  >
                    {t.trResModalHeader}
                  </button>
                )}
                {canTransferGuest && onTransferGuest && (
                  <button
                    type="button"
                    onClick={onTransferGuest}
                    className="btn-grad-primary h-10 text-xs"
                  >
                    {t.trGuestModalHeader}
                  </button>
                )}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onSkipDateConflict}
                className="btn-grad-warning h-10 text-xs"
              >
                {t.rmConflictSkipBtn}
              </button>
              <button
                type="button"
                onClick={onCloseDateConflict}
                className="btn-grad-secondary h-10 text-xs"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Extension Payment Confirmation Modal */}
      {showExtendPayModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={onCloseExtendPay}
        >
          <div
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 [background:var(--theme-banner-grad)] text-white">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Receipt className="w-4 h-4 text-emerald-400" />
                <span>{t.rmExtendPayTitle}</span>
              </div>
              <button
                type="button"
                onClick={onCloseExtendPay}
                className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-center">
              <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {pendingExtendPayAmount.toLocaleString()} {t.currencyDinar}
              </div>
              <p className="text-xs leading-relaxed text-[var(--theme-text-muted)] mb-0">
                {tf('rmExtendPayDesc', {
                  amount: pendingExtendPayAmount.toLocaleString(),
                })}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onExtendPayNow}
                  className="btn-grad-success h-10 text-xs px-3"
                >
                  {t.rmExtendPayYesBtn}
                </button>
                <button
                  type="button"
                  onClick={onExtendPayLater}
                  className="btn-grad-secondary h-10 text-xs px-3"
                >
                  {t.rmExtendPayLaterBtn}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Actor PIN Verification Modal */}
      {authAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <form
            onSubmit={onSubmitAuth}
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 [background:var(--theme-banner-grad)] text-white">
              <div className="flex items-center gap-2 font-bold text-sm">
                <ShieldCheck className="w-4 h-4 text-sky-400" />
                <span>{t.rmVerifyHeading}</span>
              </div>
              <button
                type="button"
                onClick={onCloseAuthModal}
                className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-[var(--theme-text-muted)] mb-0">{t.rmVerifyDesc}</p>
              <div>
                <label className="block text-xs font-semibold text-[var(--theme-text-muted)] mb-1">
                  {t.rmAccountLabel}
                </label>
                <select
                  value={authUser}
                  onChange={(e) => onAuthUserChange(e.target.value)}
                  className="hotel-select w-full h-10 px-3 text-sm"
                >
                  <option value="__ADMIN__">{t.loginAdminLabel}</option>
                  {employees.map((emp) => (
                    <option key={emp.name} value={emp.name}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--theme-text-muted)] mb-1">
                  {t.loginPasswordLabel}
                </label>
                <input
                  type="password"
                  autoFocus
                  value={authPass}
                  onChange={(e) => onAuthPassChange(e.target.value)}
                  placeholder="••••••"
                  className="hotel-input w-full h-10 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onCloseAuthModal}
                  className="btn-grad-secondary h-10 text-xs"
                >
                  {t.cancel}
                </button>
                <button type="submit" disabled={busy} className="btn-grad-primary h-10 text-xs">
                  {t.rmApproveBtn}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Send Existing Reservation Invoice Language Modal */}
      {showResSendLangModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={onCloseResSendLangModal}
        >
          <div
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <Send className="w-8 h-8 text-emerald-600 mx-auto" />
            <h4 className="font-extrabold text-base">{t.docLangSendTitle}</h4>
            <DocumentLangSelector value={docLang} onChange={onDocLangChange} />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onCloseResSendLangModal}
                className="btn-grad-secondary h-10 text-xs"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={onSendExistingReservationNotice}
                className="btn-grad-success h-10 text-xs"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t.docLangSendBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ask Send Reservation Invoice */}
      {showAskInvoiceModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={onCloseAskInvoiceModal}
        >
          <div
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <Send className="w-8 h-8 text-emerald-600 mx-auto" />
            <h4 className="font-extrabold text-base">{t.rmAskResInvoiceTitle}</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">{t.rmAskResInvoiceDesc}</p>
            <DocumentLangSelector value={docLang} onChange={onDocLangChange} compact />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => onFinalizeReservation(true)}
                className="btn-grad-success h-10 text-xs"
              >
                {t.rmSendAndSaveBtn}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onFinalizeReservation(false)}
                className="btn-grad-secondary h-10 text-xs"
              >
                {t.rmSaveOnlyBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Checkout Invoice Preview & Export Modal */}
      {showPrintChoiceModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
          onClick={onClosePrintChoiceModal}
        >
          <div
            className="w-full max-w-lg rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="btn-grad-primary rounded-none flex items-center justify-between px-5 py-3.5 text-white">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <Receipt className="w-4 h-4" />
                <span>{t.rmCheckoutChoiceTitle}</span>
              </div>
              <button
                type="button"
                onClick={onClosePrintChoiceModal}
                className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 pt-3 space-y-2.5">
              <DocumentLangSelector value={docLang} onChange={onDocLangChange} compact />
              <p className="text-[11px] text-[var(--theme-text-muted)] text-center mb-0">
                {t.rmCheckoutChoiceDesc}
              </p>
              <div className="grid grid-cols-2 gap-3 pt-0.5">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-amber-700 dark:text-amber-400">
                    {t.rmLatePenaltyLabel}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={checkoutLatePenalty}
                    onChange={(e) => onCheckoutLatePenaltyChange(e.target.value)}
                    placeholder="0"
                    className="hotel-input w-full h-10 px-3 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1 text-rose-700 dark:text-rose-400">
                    {t.rmFinesLabel}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={checkoutFines}
                    onChange={(e) => onCheckoutFinesChange(e.target.value)}
                    placeholder="0"
                    className="hotel-input w-full h-10 px-3 text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="p-3 sm:p-4 overflow-y-auto">
              <div dir={docI18n.dir} lang={docLang} className="invoice-capture-card">
                <UnifiedPrintHeader
                  lang={docLang}
                  brand={brand}
                  title={docI18n.t.rmCheckoutNoticeTitle}
                  serial={checkoutSerial}
                  compact
                />
                <div className="divide-y divide-dotted divide-slate-300 text-xs">
                  {checkoutInvoiceRows.map((row) => (
                    <div key={row.label} className="flex justify-between items-baseline py-1.5 gap-3">
                      <span className="font-bold text-slate-600 shrink-0">{row.label}</span>
                      <span className="font-extrabold text-slate-900 text-end break-words min-w-0 tabular-nums">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="text-center border-t border-slate-200 mt-3 pt-2 text-[11px] text-slate-500 space-y-1">
                  <ProgramIconImg brand={brand} className="program-footer-icon mx-auto" showSupportPhone />
                  <div>
                    {new Date().toLocaleDateString(docI18n.dateLocale)} -{' '}
                    {new Date().toLocaleTimeString(docI18n.dateLocale, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 p-4 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
              <button
                type="button"
                disabled={busy}
                onClick={() => onFinalizeCheckout('none')}
                className="btn-grad-secondary h-10 text-xs px-2"
              >
                {t.rmFinishNoPrintBtn}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onFinalizeCheckout('whatsapp')}
                className="btn-grad-success h-10 text-xs px-2"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>{t.rmSendWhatsappBtn}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onFinalizeCheckout('print')}
                className="btn-grad-primary h-10 text-xs px-2"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>{t.rmPrintReceiptBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Reservation Confirm */}
      {showCancelResModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={onCloseCancelResModal}
        >
          <div
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <Trash2 className="w-8 h-8 text-rose-600 mx-auto" />
            <h4 className="font-extrabold text-base">{t.rmCancelResHeading}</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">{t.rmCancelResBody}</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={onConfirmCancelReservation}
                className="btn-grad-danger h-10 text-xs"
              >
                {t.rmConfirmCancelBtn}
              </button>
              <button
                type="button"
                onClick={onCloseCancelResModal}
                className="btn-grad-secondary h-10 text-xs"
              >
                {t.undo}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Confirm */}
      {showUnsavedModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
          onClick={onContinueWorking}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-extrabold text-base mb-0">{t.rmUnsavedTitle}</h4>
            <p className="text-xs text-[var(--theme-text-muted)] leading-relaxed mb-0">
              {t.rmUnsavedBody}
            </p>
            <div className="flex items-center justify-center gap-6 pt-2 border-t border-[var(--theme-border-soft)]">
              <button
                type="button"
                onClick={onContinueWorking}
                className="bg-transparent border-0 p-1 text-sm font-extrabold text-[var(--theme-accent-primary)] underline underline-offset-4 cursor-pointer hover:opacity-80"
              >
                {t.rmUnsavedContinueBtn}
              </button>
              <button
                type="button"
                onClick={onDiscardAndClose}
                className="bg-transparent border-0 p-1 text-sm font-bold text-rose-600 dark:text-rose-400 underline underline-offset-4 cursor-pointer hover:opacity-80"
              >
                {t.rmUnsavedDiscardBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
