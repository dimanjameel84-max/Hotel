import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, Coins, Printer, Share2, Trash2, Users, X } from 'lucide-react';
import { type AppLanguage, getI18nForLang, useI18n } from '../lib/i18n';
import { captureElementToPngAndShare } from '../lib/utils';
import type { EmployeePublic, HotelBrandInfo, HrEntry, HrEntryKind } from '../types';
import { ComparisonBarChart } from './FinancialCharts';
import { type PrintPayload, UnifiedPrintHeader } from './PrintSheet';
import { DocumentLangSelector } from './ShellComponents';

interface StaffHrModalProps {
  open: boolean;
  brand: HotelBrandInfo;
  employees: EmployeePublic[];
  hrEntries: HrEntry[];
  initialEmployeeName?: string;
  busy: boolean;
  onClose: () => void;
  onSaveSalary: (empIdOrName: string, employeeName: string, salary: number) => Promise<void>;
  onAddHrEntry: (payload: {
    employeeName: string;
    kind: HrEntryKind;
    amount: number;
    leaveDays: number;
    fromDate: string;
    toDate: string;
    entryDate: string;
    note: string;
  }) => Promise<boolean>;
  onDeleteHrEntry: (entryId: string) => Promise<void>;
  onPrint: (payload: PrintPayload) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function calcInclusiveDays(fromStr: string, toStr: string): number {
  if (!fromStr || !toStr) return 1;
  const fromMs = new Date(`${fromStr}T00:00:00`).getTime();
  const toMs = new Date(`${toStr}T00:00:00`).getTime();
  if (Number.isNaN(fromMs) || Number.isNaN(toMs) || toMs < fromMs) return 1;
  return Math.max(1, Math.round((toMs - fromMs) / 86400000) + 1);
}

export const StaffHrModal: React.FC<StaffHrModalProps> = ({
  open,
  brand,
  employees,
  hrEntries,
  initialEmployeeName,
  busy,
  onClose,
  onSaveSalary,
  onAddHrEntry,
  onDeleteHrEntry,
  onPrint,
  showAlert,
}) => {
  const { t, tf, lang } = useI18n();
  const [docLang, setDocLang] = useState<AppLanguage>(lang);
  const [salaryDrafts, setSalaryDrafts] = useState<Record<string, string>>({});
  const [actionTab, setActionTab] = useState<HrEntryKind>('advance');
  const [selectedEmp, setSelectedEmp] = useState<string>('');
  const [advAmount, setAdvAmount] = useState('');
  const [entryDate, setEntryDate] = useState(todayIso());
  const [leaveFrom, setLeaveFrom] = useState(todayIso());
  const [leaveTo, setLeaveTo] = useState(todayIso());
  const [leaveDays, setLeaveDays] = useState('1');
  const [note, setNote] = useState('');
  const captureRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDocLang(lang);
  }, [lang]);

  const docI18n = getI18nForLang(docLang);

  useEffect(() => {
    const nextDrafts: Record<string, string> = {};
    for (const emp of employees) {
      nextDrafts[emp.name] = String(Math.round(Number(emp.salary || 0)));
    }
    setSalaryDrafts(nextDrafts);
  }, [employees]);

  useEffect(() => {
    if (!open) return;
    if (initialEmployeeName && employees.some((e) => e.name === initialEmployeeName)) {
      setSelectedEmp(initialEmployeeName);
    } else if (employees.length > 0 && !employees.some((e) => e.name === selectedEmp)) {
      setSelectedEmp(employees[0].name);
    }
  }, [open, initialEmployeeName, employees, selectedEmp]);

  const handleLeaveDateChange = (nextFrom: string, nextTo: string) => {
    setLeaveFrom(nextFrom);
    setLeaveTo(nextTo);
    setLeaveDays(String(calcInclusiveDays(nextFrom, nextTo)));
  };

  const empStatsMap = useMemo(() => {
    const map = new Map<string, { advances: number; leaveDays: number }>();
    for (const emp of employees) {
      map.set(emp.name, { advances: 0, leaveDays: 0 });
    }
    for (const entry of hrEntries) {
      const cur = map.get(entry.employeeName) || { advances: 0, leaveDays: 0 };
      if (entry.kind === 'advance') {
        cur.advances += Math.round(Number(entry.amount || 0));
      } else if (entry.kind === 'leave') {
        cur.leaveDays += Math.round(Number(entry.leaveDays || 0));
      }
      map.set(entry.employeeName, cur);
    }
    return map;
  }, [employees, hrEntries]);

  const kpis = useMemo(() => {
    const totalSalaries = employees.reduce(
      (sum, emp) => sum + Math.round(Number(emp.salary || 0)),
      0
    );
    let totalAdvances = 0;
    let totalLeaveDays = 0;
    for (const entry of hrEntries) {
      if (entry.kind === 'advance') totalAdvances += Math.round(Number(entry.amount || 0));
      if (entry.kind === 'leave') totalLeaveDays += Math.round(Number(entry.leaveDays || 0));
    }
    return { totalSalaries, totalAdvances, totalLeaveDays };
  }, [employees, hrEntries]);

  if (!open) return null;

  const handleSubmitEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmp = selectedEmp.trim() || employees[0]?.name || '';
    if (!targetEmp) {
      showAlert(t.notice, t.adminNoEmployees, 'warn');
      return;
    }

    if (actionTab === 'advance') {
      const amt = Math.round(Number(advAmount || 0));
      if (!Number.isFinite(amt) || amt <= 0) {
        showAlert(t.notice, t.hrAdvanceAmtLabel, 'warn');
        return;
      }
      const ok = await onAddHrEntry({
        employeeName: targetEmp,
        kind: 'advance',
        amount: amt,
        leaveDays: 0,
        fromDate: '',
        toDate: '',
        entryDate: entryDate || todayIso(),
        note: note.trim(),
      });
      if (ok) {
        setAdvAmount('');
        setNote('');
      }
      return;
    }

    const days = Math.max(1, Math.round(Number(leaveDays || 1)));
    const ok = await onAddHrEntry({
      employeeName: targetEmp,
      kind: 'leave',
      amount: 0,
      leaveDays: days,
      fromDate: leaveFrom || todayIso(),
      toDate: leaveTo || leaveFrom || todayIso(),
      entryDate: leaveFrom || todayIso(),
      note: note.trim(),
    });
    if (ok) {
      setNote('');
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
        {/* Modal Header */}
        <div className="btn-grad-primary rounded-none flex items-center justify-between gap-2 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 shrink-0" />
            <div>
              <h4 className="font-extrabold text-sm sm:text-base mb-0">{t.hrModalTitle}</h4>
              <p className="text-[11px] text-white/85 mb-0">{t.hrModalSubtitle}</p>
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

        {/* Bilingual Print & Share Toolbar */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] flex flex-wrap items-center justify-between gap-2">
          <DocumentLangSelector value={docLang} onChange={setDocLang} compact />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onPrint({
                  kind: 'hr_report',
                  lang: docLang,
                  brand,
                  employees,
                  hrEntries,
                  totalSalaries: kpis.totalSalaries,
                  totalAdvances: kpis.totalAdvances,
                  totalLeaveDays: kpis.totalLeaveDays,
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
                  `staff-payroll-hr-${todayIso()}.png`,
                  brand.hotelPhone,
                  {
                    brand,
                    lang: docLang,
                    logoOnly: true,
                    title: docI18n.t.printHrHeader,
                    subtitle: employees.map((e) => e.name).join(' · '),
                    summaryBoxes: [
                      {
                        label: docI18n.t.hrTotalSalariesKpi,
                        value: `${kpis.totalSalaries.toLocaleString()} ${docI18n.t.currencyIqd}`,
                      },
                      {
                        label: docI18n.t.hrTotalAdvancesKpi,
                        value: `${kpis.totalAdvances.toLocaleString()} ${docI18n.t.currencyIqd}`,
                      },
                      {
                        label: docI18n.t.hrTotalLeavesKpi,
                        value: String(kpis.totalLeaveDays),
                      },
                    ],
                    headers: [
                      docI18n.t.hrSelectEmpLabel,
                      docI18n.t.hrColSalary,
                      docI18n.t.hrColAdvances,
                      docI18n.t.hrColLeaves,
                    ],
                    rows: employees.map((emp) => {
                      const stats = empStatsMap.get(emp.name) || { advances: 0, leaveDays: 0 };
                      return [
                        emp.name,
                        `${Math.round(Number(emp.salary || 0)).toLocaleString()} ${docI18n.t.currencyIqd}`,
                        `${stats.advances.toLocaleString()} ${docI18n.t.currencyIqd}`,
                        String(stats.leaveDays),
                      ];
                    }),
                    footerRow: [
                      docI18n.t.printGrandTotalLabel,
                      `${kpis.totalSalaries.toLocaleString()} ${docI18n.t.currencyIqd}`,
                      `${kpis.totalAdvances.toLocaleString()} ${docI18n.t.currencyIqd}`,
                      String(kpis.totalLeaveDays),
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

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          <div dir={docI18n.dir} lang={docLang} className="space-y-5">
            {/* KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                  {docI18n.t.hrTotalSalariesKpi}
                </div>
                <div className="text-lg font-extrabold text-[var(--theme-accent-primary)] tabular-nums mt-0.5">
                  {kpis.totalSalaries.toLocaleString()} {docI18n.t.currencyIqd}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                  {docI18n.t.hrTotalAdvancesKpi}
                </div>
                <div className="text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                  {kpis.totalAdvances.toLocaleString()} {docI18n.t.currencyIqd}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                  {docI18n.t.hrTotalLeavesKpi}
                </div>
                <div className="text-lg font-extrabold text-sky-600 dark:text-sky-400 tabular-nums mt-0.5">
                  {kpis.totalLeaveDays.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Payroll & Advances Visual Chart */}
            {employees.length > 0 && (
              <ComparisonBarChart
                title={docI18n.t.chartPayrollAdvancesTitle}
                primaryLegend={docI18n.t.hrColSalary}
                secondaryLegend={docI18n.t.hrColAdvances}
                items={employees.map((emp) => {
                  const stats = empStatsMap.get(emp.name) || { advances: 0, leaveDays: 0 };
                  return {
                    label: emp.name,
                    value: Math.round(Number(emp.salary || 0)),
                    secondaryValue: stats.advances,
                    color: '#2563eb',
                    secondaryColor: '#f59e0b',
                  };
                })}
                currencySuffix={docI18n.t.currencyIqd}
                emptyLabel={docI18n.t.adminNoEmployees}
              />
            )}

            {/* Structured Payroll Sheet Table (step=1 integer amounts) */}
            <div className="overflow-x-auto rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)]">
              <table className="w-full text-center text-xs sm:text-sm">
                <thead className="[background:var(--theme-banner-grad)] text-white">
                  <tr>
                    <th className="py-2.5 px-3 w-10">#</th>
                    <th className="py-2.5 px-3 text-start">{docI18n.t.hrSelectEmpLabel}</th>
                    <th className="py-2.5 px-3">{docI18n.t.hrColSalary}</th>
                    <th className="py-2.5 px-3">{docI18n.t.hrColAdvances}</th>
                    <th className="py-2.5 px-3">{docI18n.t.hrColLeaves}</th>
                    <th className="py-2.5 px-3">{docI18n.t.adminColAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--theme-border-soft)]">
                  {employees.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-[var(--theme-text-muted)]">
                        {docI18n.t.adminNoEmployees}
                      </td>
                    </tr>
                  ) : (
                    employees.map((emp, idx) => {
                      const stats = empStatsMap.get(emp.name) || { advances: 0, leaveDays: 0 };
                      const isHighlighted = Boolean(
                        initialEmployeeName && emp.name === initialEmployeeName
                      );
                      return (
                        <tr
                          key={emp.id || emp.name}
                          className={
                            isHighlighted
                              ? 'bg-emerald-50/70 dark:bg-emerald-950/25'
                              : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                          }
                        >
                          <td className="py-2.5 px-3 tabular-nums text-[var(--theme-text-muted)] font-bold">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 text-start font-extrabold">{emp.name}</td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              step={1}
                              value={salaryDrafts[emp.name] ?? String(Math.round(Number(emp.salary || 0)))}
                              onChange={(e) =>
                                setSalaryDrafts((prev) => ({
                                  ...prev,
                                  [emp.name]: e.target.value,
                                }))
                              }
                              placeholder="250000"
                              className="hotel-input w-36 max-w-full mx-auto px-2.5 py-1.5 text-center text-xs sm:text-sm font-bold tabular-nums"
                            />
                          </td>
                          <td className="py-2.5 px-3 tabular-nums font-bold text-amber-600 dark:text-amber-400">
                            {stats.advances.toLocaleString()} {docI18n.t.currencyIqd}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums font-bold text-sky-600 dark:text-sky-400">
                            {stats.leaveDays}
                          </td>
                          <td className="py-2 px-3">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                const rawVal = Number(
                                  salaryDrafts[emp.name] ?? Number(emp.salary || 0)
                                );
                                const cleanVal = Number.isFinite(rawVal)
                                  ? Math.max(0, Math.round(rawVal))
                                  : 0;
                                void onSaveSalary(emp.id || emp.name, emp.name, cleanVal);
                              }}
                              className="btn-grad-success px-3 py-1.5 text-xs rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{t.hrSaveSalaryBtn}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Record Advance / Grant Leave Form */}
          <div className="p-4 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] space-y-3.5">
            <div className="grid grid-cols-2 gap-2 max-w-sm">
              <button
                type="button"
                onClick={() => setActionTab('advance')}
                className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  actionTab === 'advance'
                    ? 'btn-grad-primary text-white shadow-xs'
                    : 'bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)]'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                <span>{t.hrTabAdvance}</span>
              </button>
              <button
                type="button"
                onClick={() => setActionTab('leave')}
                className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  actionTab === 'leave'
                    ? 'btn-grad-primary text-white shadow-xs'
                    : 'bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)]'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>{t.hrTabLeave}</span>
              </button>
            </div>

            <form
              onSubmit={handleSubmitEntry}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
            >
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                  {t.hrSelectEmpLabel}
                </label>
                <select
                  value={selectedEmp}
                  onChange={(e) => setSelectedEmp(e.target.value)}
                  className="hotel-select w-full px-2.5 py-2 text-xs font-bold"
                >
                  {employees.map((emp) => (
                    <option key={emp.id || emp.name} value={emp.name}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </div>

              {actionTab === 'advance' ? (
                <>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                      {t.hrAdvanceAmtLabel}
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step={1}
                      value={advAmount}
                      onChange={(e) => setAdvAmount(e.target.value)}
                      placeholder="25000"
                      className="hotel-input w-full px-2.5 py-2 text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                      {t.hrEntryDateLabel}
                    </label>
                    <input
                      type="date"
                      value={entryDate}
                      onChange={(e) => setEntryDate(e.target.value)}
                      className="hotel-input w-full px-2.5 py-2 text-xs font-semibold tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                      {t.hrNoteLabel}
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={t.hrNotePh}
                      className="hotel-input w-full px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={busy || employees.length === 0}
                      className="btn-grad-primary w-full py-2 min-h-[36px] text-xs"
                    >
                      {t.hrAddAdvanceBtn}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                      {t.hrLeaveFromLabel}
                    </label>
                    <input
                      type="date"
                      value={leaveFrom}
                      onChange={(e) => handleLeaveDateChange(e.target.value, leaveTo)}
                      className="hotel-input w-full px-2 py-2 text-xs font-semibold tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                      {t.hrLeaveToLabel}
                    </label>
                    <input
                      type="date"
                      value={leaveTo}
                      onChange={(e) => handleLeaveDateChange(leaveFrom, e.target.value)}
                      className="hotel-input w-full px-2 py-2 text-xs font-semibold tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                      {t.hrLeaveDaysLabel}
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={366}
                      step={1}
                      value={leaveDays}
                      onChange={(e) => setLeaveDays(e.target.value)}
                      className="hotel-input w-full px-2 py-2 text-center text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                      {t.hrNoteLabel}
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={t.hrNotePh}
                      className="hotel-input w-full px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={busy || employees.length === 0}
                      className="btn-grad-info w-full py-2 min-h-[36px] text-xs"
                    >
                      {t.hrGrantLeaveBtn}
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>

          {/* Advances & Leaves History Table */}
          <div className="space-y-2">
            <h6 className="font-extrabold text-xs sm:text-sm text-[var(--theme-text-main)] mb-0">
              {tf('hrHistoryTitle', { count: hrEntries.length })}
            </h6>
            <div className="overflow-x-auto max-h-[240px] overflow-y-auto rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)]">
              <table className="w-full text-center text-xs">
                <thead className="bg-[var(--theme-surface-light)] border-b border-[var(--theme-border-soft)] sticky top-0 font-extrabold">
                  <tr>
                    <th className="py-2 px-2.5 text-start">{t.hrSelectEmpLabel}</th>
                    <th className="py-2 px-2.5">{t.adminColType}</th>
                    <th className="py-2 px-2.5">{t.printColAmount}</th>
                    <th className="py-2 px-2.5">{t.hrEntryDateLabel}</th>
                    <th className="py-2 px-2.5 text-start">{t.hrNoteLabel}</th>
                    <th className="py-2 px-2.5">{t.adminColAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--theme-border-soft)]">
                  {hrEntries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-[var(--theme-text-muted)]">
                        {t.hrNoEntries}
                      </td>
                    </tr>
                  ) : (
                    hrEntries.map((entry) => (
                      <tr
                        key={entry.id}
                        className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      >
                        <td className="py-2 px-2.5 text-start font-bold">{entry.employeeName}</td>
                        <td className="py-2 px-2.5 font-bold">
                          {entry.kind === 'advance' ? t.hrKindAdvance : t.hrKindLeave}
                        </td>
                        <td className="py-2 px-2.5 font-extrabold tabular-nums">
                          {entry.kind === 'advance'
                            ? `${Math.round(Number(entry.amount || 0)).toLocaleString()} ${t.currencyIqd}`
                            : `${entry.leaveDays} ${t.hrColLeaves}`}
                        </td>
                        <td className="py-2 px-2.5 tabular-nums text-[var(--theme-text-muted)]">
                          {entry.kind === 'leave' && entry.fromDate
                            ? `${entry.fromDate} → ${entry.toDate || entry.fromDate}`
                            : entry.entryDate}
                        </td>
                        <td className="py-2 px-2.5 text-start max-w-[200px] truncate">
                          {entry.note || '—'}
                        </td>
                        <td className="py-2 px-2.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void onDeleteHrEntry(entry.id)}
                            className="btn-grad-danger p-1.5 rounded-md"
                            aria-label={t.delete}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {/* Off-screen PNG Capture Card */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
        <div ref={captureRef} dir={docI18n.dir} lang={docLang} className="report-capture-card space-y-3">
          <UnifiedPrintHeader
            lang={docLang}
            brand={brand}
            title={docI18n.t.printHrHeader}
            subtitle={employees.map((e) => e.name).join(' · ')}
            compact
            logoOnly
          />
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="border border-blue-300 rounded-lg p-2 bg-blue-50 text-blue-900">
              <div className="font-bold">{docI18n.t.hrTotalSalariesKpi}</div>
              <div className="font-extrabold tabular-nums mt-0.5">
                {kpis.totalSalaries.toLocaleString()} {docI18n.t.currencyIqd}
              </div>
            </div>
            <div className="border border-amber-300 rounded-lg p-2 bg-amber-50 text-amber-900">
              <div className="font-bold">{docI18n.t.hrTotalAdvancesKpi}</div>
              <div className="font-extrabold tabular-nums mt-0.5">
                {kpis.totalAdvances.toLocaleString()} {docI18n.t.currencyIqd}
              </div>
            </div>
            <div className="border border-sky-300 rounded-lg p-2 bg-sky-50 text-sky-900">
              <div className="font-bold">{docI18n.t.hrTotalLeavesKpi}</div>
              <div className="font-extrabold tabular-nums mt-0.5">{kpis.totalLeaveDays}</div>
            </div>
          </div>

          {employees.length > 0 && (
            <ComparisonBarChart
              title={docI18n.t.chartPayrollAdvancesTitle}
              primaryLegend={docI18n.t.hrColSalary}
              secondaryLegend={docI18n.t.hrColAdvances}
              items={employees.map((emp) => {
                const stats = empStatsMap.get(emp.name) || { advances: 0, leaveDays: 0 };
                return {
                  label: emp.name,
                  value: Math.round(Number(emp.salary || 0)),
                  secondaryValue: stats.advances,
                  color: '#2563eb',
                  secondaryColor: '#f59e0b',
                };
              })}
              currencySuffix={docI18n.t.currencyIqd}
              printMode
            />
          )}

          <table className="w-full border-collapse text-xs text-center">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-2 border border-slate-900 text-start">
                  {docI18n.t.hrSelectEmpLabel}
                </th>
                <th className="p-2 border border-slate-900">{docI18n.t.hrColSalary}</th>
                <th className="p-2 border border-slate-900">{docI18n.t.hrColAdvances}</th>
                <th className="p-2 border border-slate-900">{docI18n.t.hrColLeaves}</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((emp) => {
                const stats = empStatsMap.get(emp.name) || { advances: 0, leaveDays: 0 };
                return (
                  <tr key={emp.id || emp.name}>
                    <td className="p-2 border border-slate-300 text-start font-bold">{emp.name}</td>
                    <td className="p-2 border border-slate-300 tabular-nums font-bold">
                      {Math.round(Number(emp.salary || 0)).toLocaleString()} {docI18n.t.currencyIqd}
                    </td>
                    <td className="p-2 border border-slate-300 tabular-nums font-bold text-amber-800">
                      {stats.advances.toLocaleString()} {docI18n.t.currencyIqd}
                    </td>
                    <td className="p-2 border border-slate-300 tabular-nums">{stats.leaveDays}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
