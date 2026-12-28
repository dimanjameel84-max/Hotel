import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Pencil, Printer, Receipt, Share2, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { type AppLanguage, getI18nForLang, useI18n } from '../lib/i18n';
import { captureElementToPngAndShare } from '../lib/utils';
import type { ExpenseCategorySummary, ExpenseRecord, HotelBrandInfo } from '../types';
import { CHART_PALETTE, DonutBreakdownChart } from './FinancialCharts';
import { type PrintPayload, UnifiedPrintHeader } from './PrintSheet';
import { DocumentLangSelector } from './ShellComponents';

interface ExpensesModalProps {
  open: boolean;
  brand: HotelBrandInfo;
  expenses: ExpenseRecord[];
  expenseCategories?: string[];
  busy: boolean;
  onClose: () => void;
  onAddExpense: (payload: {
    category: string;
    amount: number;
    expenseDate: string;
    note: string;
  }) => Promise<boolean>;
  onUpdateExpense: (
    expenseId: string,
    payload: {
      category: string;
      amount: number;
      expenseDate: string;
      note: string;
    }
  ) => Promise<boolean>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  onPrint: (payload: PrintPayload) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function firstDayOfMonthIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export const ExpensesModal: React.FC<ExpensesModalProps> = ({
  open,
  brand,
  expenses,
  expenseCategories = [],
  busy,
  onClose,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  onPrint,
  showAlert,
}) => {
  const { t, lang } = useI18n();
  const [docLang, setDocLang] = useState<AppLanguage>(lang);
  const [catChoice, setCatChoice] = useState<string>('__NEW__');
  const [newCatName, setNewCatName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [expDate, setExpDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [fromDate, setFromDate] = useState(firstDayOfMonthIso());
  const [toDate, setToDate] = useState(todayIso());
  const autoSelectedRef = useRef(false);
  const captureRef = useRef<HTMLDivElement>(null);

  // Edit expense state
  const [editTarget, setEditTarget] = useState<{
    id: string;
    catChoice: string;
    newCatName: string;
    amountInput: string;
    expenseDate: string;
    note: string;
  } | null>(null);

  // Admin PIN-gated delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [adminPinInput, setAdminPinInput] = useState('');
  const [pinVerifying, setPinVerifying] = useState(false);
  const [pinError, setPinError] = useState('');

  useEffect(() => {
    setDocLang(lang);
  }, [lang]);

  const docI18n = getI18nForLang(docLang);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of expenseCategories) {
      const cat = String(c || '').trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        list.push(cat);
      }
    }
    for (const ex of expenses) {
      const cat = String(ex.category || '').trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        list.push(cat);
      }
    }
    return list;
  }, [expenses, expenseCategories]);

  useEffect(() => {
    if (!autoSelectedRef.current && categories.length > 0) {
      autoSelectedRef.current = true;
      setCatChoice(categories[0]);
    } else if (
      catChoice !== '__NEW__' &&
      categories.length > 0 &&
      !categories.includes(catChoice)
    ) {
      setCatChoice(categories[0]);
    } else if (categories.length === 0) {
      setCatChoice('__NEW__');
    }
  }, [categories, catChoice]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (fromDate && e.expenseDate < fromDate) return false;
      if (toDate && e.expenseDate > toDate) return false;
      return true;
    });
  }, [expenses, fromDate, toDate]);

  const categorySummaries = useMemo((): ExpenseCategorySummary[] => {
    const map = new Map<string, ExpenseCategorySummary>();
    for (const ex of filteredExpenses) {
      const cat = String(ex.category || '').trim();
      if (!cat) continue;
      const cur = map.get(cat) || { category: cat, totalAmount: 0, count: 0 };
      cur.totalAmount += Math.round(Number(ex.amount || 0));
      cur.count += 1;
      map.set(cat, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [filteredExpenses]);

  const totalExpenses = useMemo(
    () => filteredExpenses.reduce((sum, ex) => sum + Math.round(Number(ex.amount || 0)), 0),
    [filteredExpenses]
  );

  if (!open) return null;

  const docPeriodLabel = docI18n.tf('printPeriodLine', {
    from: fromDate || '—',
    to: toDate || '—',
  });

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
    const ok = await onAddExpense({
      category: chosenCat,
      amount: cleanAmt,
      expenseDate: expDate || todayIso(),
      note: note.trim(),
    });
    if (ok) {
      autoSelectedRef.current = true;
      setCatChoice(chosenCat);
      setNewCatName('');
      setAmountInput('');
      setNote('');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const chosenCat =
      editTarget.catChoice === '__NEW__'
        ? editTarget.newCatName.trim()
        : editTarget.catChoice.trim();
    if (!chosenCat) {
      showAlert(t.notice, t.expCategoryInputLabel, 'warn');
      return;
    }
    const cleanAmt = Math.round(Number(editTarget.amountInput || 0));
    if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
      showAlert(t.notice, t.expAmountLabel, 'warn');
      return;
    }
    const ok = await onUpdateExpense(editTarget.id, {
      category: chosenCat,
      amount: cleanAmt,
      expenseDate: editTarget.expenseDate || todayIso(),
      note: editTarget.note.trim(),
    });
    if (ok) {
      setEditTarget(null);
    }
  };

  const handleConfirmPinDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    const pin = adminPinInput.trim();
    if (!pin) {
      setPinError(t.expDeletePinInvalidMsg);
      return;
    }
    setPinVerifying(true);
    setPinError('');
    try {
      await api.verifyActor('__ADMIN__', pin);
      const id = deleteTarget.id;
      setDeleteTarget(null);
      setAdminPinInput('');
      await onDeleteExpense(id);
    } catch {
      setPinError(t.expDeletePinInvalidMsg);
    } finally {
      setPinVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-[20px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="btn-grad-primary rounded-none flex items-center justify-between gap-2 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Receipt className="w-5 h-5 shrink-0" />
            <div>
              <h4 className="font-extrabold text-sm sm:text-base mb-0">{t.hubBtnExpenses}</h4>
              <p className="text-[11px] text-white/85 mb-0">{t.expModalSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar: Custom Date Range Pickers + Bilingual Selector + Print & Share */}
        <div className="px-4 sm:px-5 py-3 border-b border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] flex flex-wrap items-end justify-between gap-2.5">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-[10px] font-bold text-[var(--theme-text-muted)] mb-0.5">
                {t.rmFromDateLabel}
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="hotel-input px-2.5 py-1.5 text-xs font-semibold tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[var(--theme-text-muted)] mb-0.5">
                {t.rmToDateLabel}
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="hotel-input px-2.5 py-1.5 text-xs font-semibold tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DocumentLangSelector value={docLang} onChange={setDocLang} compact />
            <button
              type="button"
              onClick={() =>
                onPrint({
                  kind: 'expenses_report',
                  lang: docLang,
                  brand,
                  periodLabel: docPeriodLabel,
                  totalExpenses,
                  expensesCount: filteredExpenses.length,
                  categoriesCount: categorySummaries.length,
                  expensesByCategory: categorySummaries,
                  expenses: filteredExpenses,
                })
              }
              className="btn-grad-secondary px-3.5 py-2 text-xs min-h-[36px] whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.print}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await captureElementToPngAndShare(
                  captureRef.current,
                  `expenses-${fromDate || 'start'}-to-${toDate || 'end'}.png`,
                  brand.hotelPhone,
                  {
                    brand,
                    lang: docLang,
                    logoOnly: true,
                    title: docI18n.t.printExpensesHeader,
                    subtitle: docPeriodLabel,
                    summaryBoxes: [
                      {
                        label: docI18n.t.acctTotalExpenses,
                        value: `${totalExpenses.toLocaleString()} ${docI18n.t.currencyIqd}`,
                      },
                      {
                        label: docI18n.t.expSelectCategoryLabel,
                        value: String(categorySummaries.length),
                      },
                    ],
                    headers: [
                      docI18n.t.expSelectCategoryLabel,
                      docI18n.t.printColAmount,
                      docI18n.t.expDateLabel,
                      docI18n.t.expNoteLabel,
                    ],
                    rows: filteredExpenses.map((ex) => [
                      ex.category,
                      `${Number(ex.amount || 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
                      ex.expenseDate,
                      ex.note || '—',
                    ]),
                    footerRow: [
                      docI18n.t.printGrandTotalLabel,
                      `${totalExpenses.toLocaleString()} ${docI18n.t.currencyDinar}`,
                      String(filteredExpenses.length),
                      docPeriodLabel,
                    ],
                  }
                );
                if (!ok) showAlert(t.error, t.errGenericOp, 'error');
              }}
              className="btn-grad-success px-3.5 py-2 text-xs min-h-[36px] whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{t.adminSharePngBtn}</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Add Expense Form with Integer Amounts (step=1) & Dynamic Category Listbox */}
          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end p-4 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]"
          >
            <div className={catChoice === '__NEW__' ? 'sm:col-span-3' : 'sm:col-span-4'}>
              <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                {t.expSelectCategoryLabel}
              </label>
              <select
                value={catChoice}
                onChange={(e) => setCatChoice(e.target.value)}
                className="hotel-select w-full px-2.5 py-2 text-xs sm:text-sm font-bold"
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
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                  {t.expCategoryInputLabel}
                </label>
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder={t.expCategoryPh}
                  className="hotel-input w-full px-2.5 py-2 text-xs sm:text-sm"
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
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
                className="hotel-input w-full px-2.5 py-2 text-xs sm:text-sm font-bold tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                {t.expDateLabel}
              </label>
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="hotel-input w-full px-2.5 py-2 text-xs font-semibold tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                {t.expNoteLabel}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.expNotePh}
                className="hotel-input w-full px-2.5 py-2 text-xs sm:text-sm"
              />
            </div>

            <div className={catChoice === '__NEW__' ? 'sm:col-span-12 flex justify-end' : 'sm:col-span-2'}>
              <button
                type="submit"
                disabled={busy}
                className="btn-grad-primary w-full sm:w-auto px-5 py-2 min-h-[38px] text-xs font-extrabold whitespace-nowrap"
              >
                + {t.expAddBtn}
              </button>
            </div>
          </form>

          <div dir={docI18n.dir} lang={docLang} className="space-y-5">
            {/* KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                  {docI18n.t.acctTotalExpenses} ({docPeriodLabel})
                </div>
                <div className="text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                  {totalExpenses.toLocaleString()} {docI18n.t.currencyIqd}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                  {docI18n.tf('expListTitle', { count: filteredExpenses.length })}
                </div>
                <div className="text-lg font-extrabold tabular-nums mt-0.5">
                  {filteredExpenses.length}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                  {docI18n.t.expSelectCategoryLabel}
                </div>
                <div className="text-lg font-extrabold text-[var(--theme-accent-primary)] tabular-nums mt-0.5">
                  {categorySummaries.length}
                </div>
              </div>
            </div>

            {/* Visual Donut Chart ONLY (Expense Categories Breakdown) */}
            <DonutBreakdownChart
              title={docI18n.t.chartExpensesCatTitle}
              slices={categorySummaries.map((cat, idx) => ({
                label: cat.category,
                value: cat.totalAmount,
                color: CHART_PALETTE[idx % CHART_PALETTE.length],
              }))}
              centerLabel={docI18n.t.acctTotalExpenses}
              centerValue={totalExpenses.toLocaleString()}
              currencySuffix={docI18n.t.currencyIqd}
              emptyLabel={docI18n.t.expNoExpenses}
            />

            {/* Expenses Log Table */}
            <div className="space-y-2">
              <h6 className="font-extrabold text-xs text-[var(--theme-text-main)] mb-0">
                {docI18n.tf('expListTitle', { count: filteredExpenses.length })}
              </h6>
              <div className="overflow-x-auto max-h-[260px] overflow-y-auto rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)]">
                <table className="w-full text-center text-xs">
                  <thead className="[background:var(--theme-banner-grad)] text-white sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3 text-start">{docI18n.t.expSelectCategoryLabel}</th>
                      <th className="py-2.5 px-3">{docI18n.t.printColAmount}</th>
                      <th className="py-2.5 px-3">{docI18n.t.expDateLabel}</th>
                      <th className="py-2.5 px-3 text-start">{docI18n.t.expNoteLabel}</th>
                      <th className="py-2.5 px-3">{docI18n.t.adminColAction}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--theme-border-soft)]">
                    {filteredExpenses.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-[var(--theme-text-muted)]">
                          {docI18n.t.expNoExpenses}
                        </td>
                      </tr>
                    ) : (
                    filteredExpenses.map((ex) => (
                      <tr
                        key={ex.id}
                        className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      >
                        <td className="py-2 px-3 text-start font-bold">
                          <button
                            type="button"
                            onClick={() => setCatChoice(ex.category)}
                            className="hover:text-[var(--theme-accent-primary)] cursor-pointer"
                          >
                            {ex.category}
                          </button>
                        </td>
                        <td className="py-2 px-3 tabular-nums font-extrabold text-rose-600 dark:text-rose-400">
                          {Math.round(Number(ex.amount || 0)).toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                        <td className="py-2 px-3 tabular-nums text-[var(--theme-text-muted)]">
                          {ex.expenseDate}
                        </td>
                        <td className="py-2 px-3 text-start max-w-[220px] truncate">
                          {ex.note || '—'}
                        </td>
                        <td className="py-2 px-3">
                          <div className="inline-flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                const catStr = String(ex.category || '').trim();
                                const inList = categories.includes(catStr);
                                setEditTarget({
                                  id: ex.id,
                                  catChoice: inList ? catStr : '__NEW__',
                                  newCatName: inList ? '' : catStr,
                                  amountInput: String(Math.round(Number(ex.amount || 0))),
                                  expenseDate: ex.expenseDate || todayIso(),
                                  note: ex.note || '',
                                });
                              }}
                              className="btn-grad-warning p-1.5 rounded-md"
                              aria-label={t.edit}
                              title={t.edit}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setPinError('');
                                setAdminPinInput('');
                                setDeleteTarget(ex);
                              }}
                              className="btn-grad-danger p-1.5 rounded-md"
                              aria-label={t.delete}
                              title={t.delete}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        </div>
      </div>

      {/* Edit Expense Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
          onClick={() => setEditTarget(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          >
            <div className="btn-grad-warning rounded-none flex items-center justify-between px-5 py-3.5 font-extrabold text-sm">
              <span>{t.expEditModalTitle}</span>
              <button type="button" onClick={() => setEditTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold mb-1">{t.expSelectCategoryLabel}</label>
                <select
                  value={editTarget.catChoice}
                  onChange={(e) => setEditTarget({ ...editTarget, catChoice: e.target.value })}
                  className="hotel-select w-full px-3 py-2 text-sm font-bold"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value="__NEW__">{t.expNewCategoryOption}</option>
                </select>
              </div>
              {editTarget.catChoice === '__NEW__' && (
                <div>
                  <label className="block text-xs font-bold mb-1">{t.expCategoryInputLabel}</label>
                  <input
                    type="text"
                    value={editTarget.newCatName}
                    onChange={(e) => setEditTarget({ ...editTarget, newCatName: e.target.value })}
                    className="hotel-input w-full px-3 py-2 text-sm"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold mb-1">{t.expAmountLabel}</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    value={editTarget.amountInput}
                    onChange={(e) => setEditTarget({ ...editTarget, amountInput: e.target.value })}
                    className="hotel-input w-full px-3 py-2 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.expDateLabel}</label>
                  <input
                    type="date"
                    value={editTarget.expenseDate}
                    onChange={(e) => setEditTarget({ ...editTarget, expenseDate: e.target.value })}
                    className="hotel-input w-full px-3 py-2 text-xs font-semibold tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">{t.expNoteLabel}</label>
                <input
                  type="text"
                  value={editTarget.note}
                  onChange={(e) => setEditTarget({ ...editTarget, note: e.target.value })}
                  className="hotel-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-between gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="btn-grad-secondary px-4 min-h-[40px] text-xs"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-grad-warning px-5 min-h-[40px] text-xs"
                >
                  {t.adminSaveChangesBtn}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Admin PIN Gate Modal for Expense Deletion */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4"
          onClick={() => {
            setDeleteTarget(null);
            setAdminPinInput('');
            setPinError('');
          }}
        >
          <form
            onSubmit={handleConfirmPinDelete}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          >
            <div className="btn-grad-danger rounded-none flex items-center justify-between px-5 py-3.5 text-white font-extrabold text-sm">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4" />
                <span>{t.expDeleteConfirmTitle}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setAdminPinInput('');
                  setPinError('');
                }}
                className="cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-xs space-y-1">
                <div className="font-extrabold">{deleteTarget.category}</div>
                <div className="font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                  {Math.round(Number(deleteTarget.amount || 0)).toLocaleString()} {t.currencyIqd} ·{' '}
                  {deleteTarget.expenseDate}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5">{t.expDeleteAdminPinPrompt}</label>
                <input
                  type="password"
                  autoFocus
                  value={adminPinInput}
                  onChange={(e) => {
                    setAdminPinInput(e.target.value);
                    if (pinError) setPinError('');
                  }}
                  placeholder={t.expDeleteAdminPinPh}
                  className="hotel-input w-full px-3.5 py-2 text-sm text-center font-bold"
                />
                {pinError && (
                  <p className="text-xs font-bold text-rose-600 dark:text-rose-400 mt-1.5 mb-0">
                    {pinError}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setDeleteTarget(null);
                    setAdminPinInput('');
                    setPinError('');
                  }}
                  className="btn-grad-secondary min-h-[40px] text-xs"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={busy || pinVerifying}
                  className="btn-grad-danger min-h-[40px] text-xs"
                >
                  {t.adminConfirmDeleteBtn}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Off-screen PNG Capture Card */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
        <div ref={captureRef} dir={docI18n.dir} lang={docLang} className="report-capture-card space-y-3">
          <UnifiedPrintHeader
            lang={docLang}
            brand={brand}
            title={docI18n.t.printExpensesHeader}
            subtitle={docPeriodLabel}
            compact
            logoOnly
          />
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="border border-rose-300 rounded-lg p-2 bg-rose-50 text-rose-900">
              <div className="font-bold">{docI18n.t.acctTotalExpenses}</div>
              <div className="font-extrabold tabular-nums mt-0.5">
                {totalExpenses.toLocaleString()} {docI18n.t.currencyIqd}
              </div>
            </div>
            <div className="border border-slate-300 rounded-lg p-2 bg-slate-50">
              <div className="font-bold text-slate-600">
                {docI18n.tf('expListTitle', { count: filteredExpenses.length })}
              </div>
              <div className="font-extrabold tabular-nums mt-0.5">{filteredExpenses.length}</div>
            </div>
            <div className="border border-slate-300 rounded-lg p-2 bg-slate-50">
              <div className="font-bold text-slate-600">{docI18n.t.expSelectCategoryLabel}</div>
              <div className="font-extrabold tabular-nums mt-0.5">{categorySummaries.length}</div>
            </div>
          </div>

          {categorySummaries.length > 0 && (
            <DonutBreakdownChart
              title={docI18n.t.chartExpensesCatTitle}
              slices={categorySummaries.map((cat, idx) => ({
                label: cat.category,
                value: cat.totalAmount,
                color: CHART_PALETTE[idx % CHART_PALETTE.length],
              }))}
              centerLabel={docI18n.t.acctTotalExpenses}
              centerValue={totalExpenses.toLocaleString()}
              currencySuffix={docI18n.t.currencyIqd}
              printMode
            />
          )}

          <table className="w-full border-collapse text-xs text-center">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-2 border border-slate-900 text-start">
                  {docI18n.t.expSelectCategoryLabel}
                </th>
                <th className="p-2 border border-slate-900">{docI18n.t.printColAmount}</th>
                <th className="p-2 border border-slate-900">{docI18n.t.expDateLabel}</th>
                <th className="p-2 border border-slate-900 text-start">
                  {docI18n.t.expNoteLabel}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredExpenses.map((ex) => (
                <tr key={ex.id}>
                  <td className="p-2 border border-slate-300 text-start font-bold">
                    {ex.category}
                  </td>
                  <td className="p-2 border border-slate-300 tabular-nums font-extrabold text-rose-800">
                    {Math.round(Number(ex.amount || 0)).toLocaleString()} {docI18n.t.currencyDinar}
                  </td>
                  <td className="p-2 border border-slate-300 tabular-nums">{ex.expenseDate}</td>
                  <td className="p-2 border border-slate-300 text-start">{ex.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
