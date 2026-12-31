import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Printer, Receipt, X } from 'lucide-react';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import {
  getPinAttemptMessage,
  getPinAttemptStatus,
  isInvalidPinError,
  recordPinFailure,
  recordPinSuccess,
  usePinAttemptStatus,
} from '../lib/pinAttemptLimiter';
import { extractFriendlyErrorMessage, SoundFX } from '../lib/utils';
import type { EmployeePublic, HotelBrandInfo, UserRole, VoucherRecord } from '../types';
import type { PrintPayload } from './PrintSheet';

interface DailyExpenseModalProps {
  open: boolean;
  brand: HotelBrandInfo;
  employees: EmployeePublic[];
  currentUser: { role: UserRole; name: string };
  expenseCategories: string[];
  onClose: () => void;
  onExpenseRecorded: (nextCategories: string[]) => void;
  onPrint: (payload: PrintPayload) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const DailyExpenseModal: React.FC<DailyExpenseModalProps> = ({
  open,
  brand,
  currentUser,
  expenseCategories,
  onClose,
  onExpenseRecorded,
  onPrint,
  showAlert,
}) => {
  const { t, lang } = useI18n();
  const [catChoice, setCatChoice] = useState<string>('__NEW__');
  const [newCatName, setNewCatName] = useState('');
  const [partyName, setPartyName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [expDate, setExpDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [printVoucher, setPrintVoucher] = useState(true);
  const [actorPin, setActorPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const activeActorKey = currentUser.role === 'ADMIN' ? '__ADMIN__' : currentUser.name;
  const pinAttemptStatus = usePinAttemptStatus('verify', activeActorKey);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of expenseCategories) {
      const cat = String(raw || '').trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        list.push(cat);
      }
    }
    return list;
  }, [expenseCategories]);

  useEffect(() => {
    if (!open) return;
    setActorPin('');
    setExpDate(todayIso());
    if (categories.length > 0 && catChoice === '__NEW__' && !newCatName) {
      setCatChoice(categories[0]);
    } else if (categories.length === 0) {
      setCatChoice('__NEW__');
    }
  }, [open, categories, catChoice, newCatName]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenCat = catChoice === '__NEW__' ? newCatName.trim() : catChoice.trim();
    if (!chosenCat) {
      showAlert(t.notice, t.expCategoryInputLabel, 'warn');
      return;
    }
    const cleanAmt = Math.round(Number(amountInput || 0));
    if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
      showAlert(t.notice, t.expAmountLabel, 'warn');
      return;
    }
    const liveStatus = getPinAttemptStatus('verify', activeActorKey);
    if (liveStatus.isDisabled) {
      showAlert(t.rmAuthErrTitle, getPinAttemptMessage(liveStatus, lang), 'error');
      return;
    }
    if (!actorPin.trim()) {
      showAlert(t.notice, t.dailyExpPinLabel, 'warn');
      return;
    }

    setSubmitting(true);
    try {
      const verified = await api.verifyActor(activeActorKey, actorPin.trim());
      if (!verified.success || !verified.ticket) {
        const nextStatus = recordPinFailure('verify', activeActorKey);
        showAlert(
          t.rmAuthErrTitle,
          nextStatus.isDisabled ? getPinAttemptMessage(nextStatus, lang) : t.rmAuthErrMsg,
          'error'
        );
        return;
      }
      recordPinSuccess('verify', activeActorKey);

      const finalParty = partyName.trim() || verified.actorName;
      const res: { voucher: VoucherRecord; expenseCategories: string[] } =
        await api.addDailyExpense({
          category: chosenCat,
          partyName: finalParty,
          amount: cleanAmt,
          expenseDate: expDate || todayIso(),
          note: note.trim(),
          actorTicket: verified.ticket,
        });

      SoundFX.playOperation();
      onExpenseRecorded(res.expenseCategories);

      setNewCatName('');
      setPartyName('');
      setAmountInput('');
      setNote('');
      setActorPin('');

      if (printVoucher) {
        onPrint({
          kind: 'voucher_receipt',
          lang,
          brand,
          voucher: res.voucher,
        });
      }

      onClose();
      showAlert(t.saved, t.dailyExpSavedMsg, 'success');
    } catch (err) {
      if (isInvalidPinError(err)) {
        const nextStatus = recordPinFailure('verify', activeActorKey);
        if (nextStatus.isDisabled) {
          showAlert(t.rmAuthErrTitle, getPinAttemptMessage(nextStatus, lang), 'error');
          return;
        }
      }
      showAlert(
        t.error,
        extractFriendlyErrorMessage(err, t.errGenericOp),
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-[20px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="btn-grad-warning rounded-none flex items-center justify-between gap-2 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Receipt className="w-5 h-5 shrink-0" />
            <div>
              <h4 className="font-extrabold text-sm sm:text-base mb-0">
                {t.dailyExpModalTitle}
              </h4>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-black/10 hover:bg-black/20 cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body (Zero admin financial details displayed) */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">
                {t.expSelectCategoryLabel}
              </label>
              <select
                value={catChoice}
                onChange={(e) => setCatChoice(e.target.value)}
                className="hotel-select w-full px-3 py-2 text-xs sm:text-sm font-bold"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="__NEW__">{t.expNewCategoryOption}</option>
              </select>
            </div>

            {catChoice === '__NEW__' && (
              <div>
                <label className="block text-xs font-bold mb-1">
                  {t.expCategoryInputLabel}
                </label>
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder={t.expCategoryPh}
                  className="hotel-input w-full px-3 py-2 text-xs sm:text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold mb-1">
                {t.dailyExpPartyLabel}
              </label>
              <input
                type="text"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder={t.dailyExpPartyPh}
                className="hotel-input w-full px-3 py-2 text-xs sm:text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                {t.expAmountLabel}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="25000"
                className="hotel-input w-full px-3 py-2 text-xs sm:text-sm font-bold tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                {t.expDateLabel}
              </label>
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="hotel-input w-full px-3 py-2 text-xs font-semibold tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">
                {t.expNoteLabel}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.expNotePh}
                className="hotel-input w-full px-3 py-2 text-xs sm:text-sm"
              />
            </div>
          </div>

          <div className="hotel-subtle-box p-3 space-y-2.5">
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
              <input
                type="checkbox"
                checked={printVoucher}
                onChange={(e) => setPrintVoucher(e.target.checked)}
                className="w-4 h-4 accent-amber-600 rounded"
              />
              <span>{t.dailyExpPrintVoucherCheck}</span>
            </label>
          </div>

          {/* Mandatory PIN Verification Gate */}
          <div className="rounded-xl border-2 border-[var(--theme-border-accent)] bg-[var(--theme-surface-light)] p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--theme-accent-primary)]">
              <Lock className="w-3.5 h-3.5" />
              <span>{t.dailyExpVerifyTitle}</span>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {t.dailyExpPinLabel} <span className="text-rose-600">*</span>
                </label>
                <input
                  type="password"
                  disabled={pinAttemptStatus.isDisabled}
                  value={actorPin}
                  onChange={(e) => setActorPin(e.target.value)}
                  placeholder="••••••"
                  autoComplete="off"
                  className="hotel-input w-full px-3 py-2 text-xs font-bold disabled:opacity-55"
                />
              </div>
              {pinAttemptStatus.isDisabled && (
                <p className="text-xs font-bold text-rose-600 dark:text-rose-400 mb-0">
                  {getPinAttemptMessage(pinAttemptStatus, lang)}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="btn-grad-secondary px-4 min-h-[42px] text-xs"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting || pinAttemptStatus.isDisabled}
              className="btn-grad-primary flex-1 px-5 min-h-[42px] text-xs font-extrabold disabled:opacity-55"
            >
              {printVoucher ? (
                <>
                  <Printer className="w-4 h-4" />
                  <span>{t.dailyExpSubmitPrintBtn}</span>
                </>
              ) : (
                <span>{t.dailyExpSubmitBtn}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
