import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Printer, ScrollText, Search, Share2, Trash2, X } from 'lucide-react';
import { type AppLanguage, getI18nForLang, useI18n } from '../lib/i18n';
import { captureElementToPngAndShare } from '../lib/utils';
import type {
  EmployeePublic,
  ExpenseRecord,
  HotelBrandInfo,
  VoucherRecord,
} from '../types';
import { type PrintPayload, UnifiedPrintHeader } from './PrintSheet';
import { DocumentLangSelector } from './ShellComponents';

interface VouchersModalProps {
  open: boolean;
  brand: HotelBrandInfo;
  vouchers: VoucherRecord[];
  employees: EmployeePublic[];
  expenseCategories: string[];
  expenses: ExpenseRecord[];
  busy: boolean;
  onClose: () => void;
  onAddVoucher: (payload: {
    partyName: string;
    category: string;
    amount: number;
    voucherDate: string;
    note: string;
    includeInExpenses: boolean;
  }) => Promise<VoucherRecord | null>;
  onDeleteVoucher: (voucherId: string, linkedExpenseId?: string) => Promise<void>;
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

export const VouchersModal: React.FC<VouchersModalProps> = ({
  open,
  brand,
  vouchers,
  employees,
  expenseCategories,
  expenses,
  busy,
  onClose,
  onAddVoucher,
  onDeleteVoucher,
  onPrint,
  showAlert,
}) => {
  const { t, lang } = useI18n();
  const [docLang, setDocLang] = useState<AppLanguage>(lang);
  const [partyName, setPartyName] = useState('');
  const [catChoice, setCatChoice] = useState<string>('__NEW__');
  const [newCatName, setNewCatName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [voucherDate, setVoucherDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [includeInExpenses, setIncludeInExpenses] = useState(true);
  const [periodFilter, setPeriodFilter] = useState<'month' | 'all'>('month');
  const [searchQuery, setSearchQuery] = useState('');
  const autoSelectedRef = useRef(false);
  const captureRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDocLang(lang);
  }, [lang]);

  const docI18n = getI18nForLang(docLang);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const add = (raw?: string) => {
      const cat = String(raw || '').trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        list.push(cat);
      }
    };
    for (const c of expenseCategories) add(c);
    for (const ex of expenses) add(ex.category);
    for (const v of vouchers) add(v.category);
    return list;
  }, [expenseCategories, expenses, vouchers]);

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

  const filteredVouchers = useMemo(() => {
    const fromD = firstDayOfMonthIso();
    const toD = todayIso();
    const q = searchQuery.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (periodFilter === 'month' && (v.voucherDate < fromD || v.voucherDate > toD)) {
        return false;
      }
      if (!q) return true;
      const hay = `${v.voucherNumber} ${v.partyName} ${v.category} ${v.note} ${v.recordedBy}`.toLowerCase();
      return hay.includes(q);
    });
  }, [vouchers, periodFilter, searchQuery]);

  const totalAmount = useMemo(
    () => filteredVouchers.reduce((sum, v) => sum + Math.round(Number(v.amount || 0)), 0),
    [filteredVouchers]
  );

  if (!open) return null;

  const docPeriodLabel =
    periodFilter === 'month' ? docI18n.t.expPeriodThisMonth : docI18n.t.expPeriodAll;

  const submitVoucher = async (printAfter: boolean) => {
    const cleanParty = partyName.trim();
    if (!cleanParty) {
      showAlert(t.notice, t.vchPartyLabel, 'warn');
      return;
    }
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
    const created = await onAddVoucher({
      partyName: cleanParty,
      category: chosenCat,
      amount: cleanAmt,
      voucherDate: voucherDate || todayIso(),
      note: note.trim(),
      includeInExpenses,
    });
    if (created) {
      autoSelectedRef.current = true;
      setCatChoice(chosenCat);
      setNewCatName('');
      setPartyName('');
      setAmountInput('');
      setNote('');
      if (printAfter) {
        onPrint({
          kind: 'voucher_receipt',
          lang: docLang,
          brand,
          voucher: created,
        });
      }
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
            <ScrollText className="w-5 h-5 shrink-0" />
            <div>
              <h4 className="font-extrabold text-sm sm:text-base mb-0">{t.vchModalTitle}</h4>
              <p className="text-[11px] text-white/85 mb-0">{t.vchModalSubtitle}</p>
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

        {/* Toolbar */}
        <div className="px-4 sm:px-5 py-3 border-b border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)] p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setPeriodFilter('month')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
                  periodFilter === 'month'
                    ? 'btn-grad-primary text-white shadow-xs'
                    : 'text-[var(--theme-text-muted)]'
                }`}
              >
                {t.expPeriodThisMonth}
              </button>
              <button
                type="button"
                onClick={() => setPeriodFilter('all')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
                  periodFilter === 'all'
                    ? 'btn-grad-primary text-white shadow-xs'
                    : 'text-[var(--theme-text-muted)]'
                }`}
              >
                {t.expPeriodAll}
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--theme-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.vchSearchPh}
                className="hotel-input ps-8 pe-3 py-1.5 text-xs w-52 sm:w-64"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DocumentLangSelector value={docLang} onChange={setDocLang} compact />
            <button
              type="button"
              onClick={() =>
                onPrint({
                  kind: 'vouchers_archive_report',
                  lang: docLang,
                  brand,
                  periodLabel: docPeriodLabel,
                  totalAmount,
                  vouchers: filteredVouchers,
                })
              }
              className="btn-grad-secondary px-3.5 py-2 text-xs min-h-[36px] whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.vchArchivePrintBtn}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await captureElementToPngAndShare(
                  captureRef.current,
                  `vouchers-archive-${periodFilter}-${todayIso()}.png`,
                  brand.hotelPhone,
                  {
                    brand,
                    lang: docLang,
                    logoOnly: true,
                    title: docI18n.t.printVouchersArchiveHeader,
                    subtitle: docPeriodLabel,
                    summaryBoxes: [
                      {
                        label: docI18n.t.vchTotalKpi,
                        value: `${totalAmount.toLocaleString()} ${docI18n.t.currencyIqd}`,
                      },
                      {
                        label: docI18n.tf('vchArchiveTitle', { count: filteredVouchers.length }),
                        value: String(filteredVouchers.length),
                      },
                    ],
                    headers: [
                      docI18n.t.vchNumberCol,
                      docI18n.t.vchPartyLabel,
                      docI18n.t.expSelectCategoryLabel,
                      docI18n.t.printColAmount,
                      docI18n.t.expDateLabel,
                    ],
                    rows: filteredVouchers.map((v) => [
                      v.voucherNumber,
                      v.partyName,
                      v.category,
                      `${Math.round(Number(v.amount || 0)).toLocaleString()} ${docI18n.t.currencyIqd}`,
                      v.voucherDate,
                    ]),
                    footerRow: [
                      docI18n.t.printGrandTotalLabel,
                      String(filteredVouchers.length),
                      '—',
                      `${totalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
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
          {/* Add Voucher Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitVoucher(true);
            }}
            className="p-4 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] space-y-3"
          >
            <h6 className="text-xs sm:text-sm font-extrabold text-[var(--theme-accent-primary)] border-b border-[var(--theme-border-soft)] pb-2 mb-0">
              {t.vchIssueSectionTitle}
            </h6>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                  {t.vchPartyLabel}
                </label>
                <input
                  type="text"
                  list="voucher-party-list"
                  value={partyName}
                  onChange={(e) => setPartyName(e.target.value)}
                  placeholder={t.vchPartyPh}
                  className="hotel-input w-full px-2.5 py-2 text-xs sm:text-sm font-bold"
                />
                <datalist id="voucher-party-list">
                  {employees.map((emp) => (
                    <option key={emp.id || emp.name} value={emp.name} />
                  ))}
                </datalist>
              </div>

              <div className={catChoice === '__NEW__' ? 'sm:col-span-2' : 'sm:col-span-3'}>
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
                <div className="sm:col-span-2">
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
                  value={voucherDate}
                  onChange={(e) => setVoucherDate(e.target.value)}
                  className="hotel-input w-full px-2.5 py-2 text-xs font-semibold tabular-nums"
                />
              </div>

              <div className={catChoice === '__NEW__' ? 'sm:col-span-1' : 'sm:col-span-2'}>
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
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeInExpenses}
                  onChange={(e) => setIncludeInExpenses(e.target.checked)}
                  className="w-4 h-4 accent-[var(--theme-accent-primary)] rounded"
                />
                <span>{t.vchIncludeExpenseCheck}</span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void submitVoucher(false)}
                  className="btn-grad-secondary px-4 py-2 min-h-[38px] text-xs font-extrabold whitespace-nowrap"
                >
                  {t.vchSaveOnlyBtn}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-grad-primary px-5 py-2 min-h-[38px] text-xs font-extrabold whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t.vchSaveAndPrintBtn}</span>
                </button>
              </div>
            </div>
          </form>

          <div dir={docI18n.dir} lang={docLang} className="space-y-5">
            {/* KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-center">
              <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                  {docI18n.tf('vchArchiveTitle', { count: filteredVouchers.length })} ({docPeriodLabel})
                </div>
                <div className="text-lg font-extrabold tabular-nums mt-0.5">
                  {filteredVouchers.length}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                  {docI18n.t.vchTotalKpi} ({docPeriodLabel})
                </div>
                <div className="text-lg font-extrabold text-[var(--theme-accent-primary)] tabular-nums mt-0.5">
                  {totalAmount.toLocaleString()} {docI18n.t.currencyIqd}
                </div>
              </div>
            </div>

            {/* Archive Table */}
            <div className="space-y-2">
              <h6 className="font-extrabold text-xs text-[var(--theme-text-main)] mb-0">
                {docI18n.tf('vchArchiveTitle', { count: filteredVouchers.length })}
              </h6>
              <div className="overflow-x-auto max-h-[300px] overflow-y-auto rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)]">
                <table className="w-full text-center text-xs">
                  <thead className="[background:var(--theme-banner-grad)] text-white sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">{docI18n.t.vchNumberCol}</th>
                      <th className="py-2.5 px-3 text-start">{docI18n.t.vchPartyLabel}</th>
                      <th className="py-2.5 px-3 text-start">{docI18n.t.expSelectCategoryLabel}</th>
                      <th className="py-2.5 px-3">{docI18n.t.printColAmount}</th>
                      <th className="py-2.5 px-3">{docI18n.t.expDateLabel}</th>
                      <th className="py-2.5 px-3">{docI18n.t.vchRecordedByCol}</th>
                      <th className="py-2.5 px-3 text-start">{docI18n.t.expNoteLabel}</th>
                      <th className="py-2.5 px-3">{docI18n.t.adminColAction}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--theme-border-soft)]">
                    {filteredVouchers.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-[var(--theme-text-muted)]">
                          {docI18n.t.vchNoVouchers}
                        </td>
                      </tr>
                    ) : (
                      filteredVouchers.map((v) => (
                        <tr
                          key={v.id}
                          className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                        >
                          <td className="py-2 px-3 font-mono-nums font-bold text-[var(--theme-accent-primary)] whitespace-nowrap">
                            {v.voucherNumber}
                          </td>
                          <td className="py-2 px-3 text-start font-extrabold">{v.partyName}</td>
                          <td className="py-2 px-3 text-start">
                            <div className="font-semibold">{v.category}</div>
                            {v.linkedExpenseId && (
                              <span className="inline-block mt-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                                {docI18n.t.vchLinkedBadge}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 tabular-nums font-extrabold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                            {Math.round(Number(v.amount || 0)).toLocaleString()} {docI18n.t.currencyIqd}
                          </td>
                          <td className="py-2 px-3 tabular-nums text-[var(--theme-text-muted)] whitespace-nowrap">
                            {v.voucherDate}
                          </td>
                          <td className="py-2 px-3 font-semibold">{v.recordedBy}</td>
                          <td className="py-2 px-3 text-start max-w-[200px] truncate">
                            {v.note || '—'}
                          </td>
                          <td className="py-2 px-3">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onPrint({
                                    kind: 'voucher_receipt',
                                    lang: docLang,
                                    brand,
                                    voucher: v,
                                  })
                                }
                                title={t.vchReprintTooltip}
                                className="btn-grad-info p-1.5 rounded-md"
                                aria-label={t.vchReprintTooltip}
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void onDeleteVoucher(v.id, v.linkedExpenseId)}
                                className="btn-grad-danger p-1.5 rounded-md"
                                aria-label={t.delete}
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

      {/* Off-screen PNG Capture Card */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
        <div ref={captureRef} dir={docI18n.dir} lang={docLang} className="report-capture-card space-y-3">
          <UnifiedPrintHeader
            lang={docLang}
            brand={brand}
            title={docI18n.t.printVouchersArchiveHeader}
            subtitle={docPeriodLabel}
            compact
            logoOnly
          />
          <div className="grid grid-cols-2 gap-2 text-center text-xs">
            <div className="border border-slate-300 rounded-lg p-2 bg-slate-50">
              <div className="font-bold text-slate-600">
                {docI18n.tf('vchArchiveTitle', { count: filteredVouchers.length })}
              </div>
              <div className="font-extrabold tabular-nums mt-0.5">{filteredVouchers.length}</div>
            </div>
            <div className="border border-indigo-400 rounded-lg p-2 bg-indigo-50 text-indigo-950">
              <div className="font-bold">{docI18n.t.vchTotalKpi}</div>
              <div className="font-extrabold tabular-nums mt-0.5">
                {totalAmount.toLocaleString()} {docI18n.t.currencyIqd}
              </div>
            </div>
          </div>

          <table className="w-full border-collapse text-xs text-center">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-2 border border-slate-900">{docI18n.t.vchNumberCol}</th>
                <th className="p-2 border border-slate-900 text-start">
                  {docI18n.t.vchPartyLabel}
                </th>
                <th className="p-2 border border-slate-900 text-start">
                  {docI18n.t.expSelectCategoryLabel}
                </th>
                <th className="p-2 border border-slate-900">{docI18n.t.printColAmount}</th>
                <th className="p-2 border border-slate-900">{docI18n.t.expDateLabel}</th>
              </tr>
            </thead>
            <tbody>
              {filteredVouchers.map((v) => (
                <tr key={v.id}>
                  <td className="p-2 border border-slate-300 font-mono-nums font-bold">
                    {v.voucherNumber}
                  </td>
                  <td className="p-2 border border-slate-300 text-start font-bold">
                    {v.partyName}
                  </td>
                  <td className="p-2 border border-slate-300 text-start">{v.category}</td>
                  <td className="p-2 border border-slate-300 tabular-nums font-extrabold text-indigo-900">
                    {Math.round(Number(v.amount || 0)).toLocaleString()} {docI18n.t.currencyDinar}
                  </td>
                  <td className="p-2 border border-slate-300 tabular-nums">{v.voucherDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
