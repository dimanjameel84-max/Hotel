import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileOutput, Printer, Share2, X } from 'lucide-react';
import { type AppLanguage, getI18nForLang, useI18n } from '../lib/i18n';
import {
  captureElementToPngAndShare,
  captureStructuredReceiptToPngAndShare,
  collectHotelUniquePhones,
  formatDateWithWeekday,
  generateQrPngDataUrl,
  getEffectiveLogoSrc,
  isSafeHttpUrl,
  type TableReportPngOptions,
} from '../lib/utils';
import type {
  CheckoutReportEmployeeRow,
  EmployeePublic,
  ExpenseCategorySummary,
  ExpenseRecord,
  HotelBrandInfo,
  HrEntry,
  VoucherRecord,
} from '../types';
import {
  CHART_PALETTE,
  ComparisonBarChart,
  DonutBreakdownChart,
  ProfitBridgeChart,
  VerticalColumnChart,
} from './FinancialCharts';
import { DocumentLangSelector, HotelLogo, ProgramIconImg } from './ShellComponents';

export const UnifiedPrintHeader: React.FC<{
  brand: HotelBrandInfo;
  title?: string;
  subtitle?: string;
  serial?: string;
  compact?: boolean;
  logoOnly?: boolean;
  lang?: AppLanguage;
}> = ({ brand, title, subtitle, serial, compact, logoOnly = false, lang }) => {
  const { lang: appLang } = useI18n();
  const { dir, t } = getI18nForLang(lang || appLang);
  const phones = collectHotelUniquePhones(brand);
  const locationQrSrc = useMemo(() => {
    const mapUrl = String(brand.hotelMapUrl || '').trim();
    if (mapUrl && isSafeHttpUrl(mapUrl)) {
      const qr = generateQrPngDataUrl(mapUrl, 240, { icon: 'location' });
      if (qr) return qr;
    }
    return String(brand.hotelLocationQr || '').trim();
  }, [brand.hotelMapUrl, brand.hotelLocationQr]);

  const barcodeSrc = useMemo(() => {
    const webUrl = String(brand.appWebUrl || '').trim();
    if (webUrl && isSafeHttpUrl(webUrl)) {
      const qr = generateQrPngDataUrl(webUrl, 320, { icon: 'link' });
      if (qr) return qr;
    }
    return String(brand.hotelBarcode || '').trim();
  }, [brand.hotelBarcode, brand.appWebUrl]);

  if (logoOnly) {
    const headerLang = lang || appLang;
    return (
      <div
        dir={dir}
        lang={headerLang}
        className={`border-b-2 border-slate-900 text-center space-y-1 ${
          compact ? 'pb-2.5 mb-3' : 'pb-3.5 mb-4'
        }`}
      >
        <HotelLogo
          src={getEffectiveLogoSrc(brand)}
          alt={brand.hotelName}
          className={compact ? 'h-14 mb-1' : 'h-16 mb-1'}
        />
        {title && (
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 pt-0.5">
            {title}
          </h2>
        )}
        {subtitle && <div className="text-xs text-slate-600">{subtitle}</div>}
        {serial && (
          <div className="text-xs font-bold font-mono-nums text-slate-800">
            {t.printRefPrefix} {serial}
          </div>
        )}
      </div>
    );
  }

  const hasAnyQr = Boolean(barcodeSrc || locationQrSrc);

  return (
    <div
      dir={dir}
      lang={lang || appLang}
      className={`border-b-2 border-slate-900 ${compact ? 'pb-2.5 mb-3' : 'pb-3.5 mb-4'}`}
    >
      <div className="flex flex-nowrap items-start justify-between gap-2 sm:gap-3 print:gap-3 [.report-capture-card_&]:gap-3">
        {/* Start column: Hotel Barcode */}
        {hasAnyQr && (
          <div className="w-[68px] sm:w-[88px] print:w-[88px] [.report-capture-card_&]:w-[88px] shrink-0 text-center">
            {barcodeSrc ? (
              <>
                <img
                  src={barcodeSrc}
                  alt={t.printHotelBarcodeAlt}
                  referrerPolicy="no-referrer"
                  className="w-[64px] h-[64px] sm:w-[74px] sm:h-[74px] print:w-[74px] print:h-[74px] [.report-capture-card_&]:w-[74px] [.report-capture-card_&]:h-[74px] max-w-full object-contain mx-auto rounded-lg border border-slate-300 bg-white p-1"
                />
                <div className="text-[8.5px] sm:text-[9px] print:text-[9px] [.report-capture-card_&]:text-[9px] font-bold text-slate-600 mt-1 leading-tight">
                  {t.printWebsiteContact}
                </div>
              </>
            ) : (
              <div className="w-full" />
            )}
          </div>
        )}

        {/* Center column: Logo + Name + Contact */}
        <div className="min-w-0 flex-1 text-center space-y-1">
          <HotelLogo
            src={getEffectiveLogoSrc(brand)}
            alt={brand.hotelName}
            className={compact ? 'h-12 mb-1' : 'h-14 mb-1'}
          />
          <div className="text-base sm:text-lg font-extrabold text-slate-900 break-words">
            {brand.hotelName || t.defaultBrandTitle}
          </div>
          {brand.hotelAddress && (
            <div className="text-[11px] font-semibold text-slate-700 break-words">
              {brand.hotelAddress}
            </div>
          )}
          {phones.length > 0 && (
            <div
              className="flex flex-wrap justify-center gap-1.5 text-[10px] font-bold text-slate-800"
              dir="ltr"
            >
              {phones.map((ph) => (
                <span
                  key={ph}
                  className="px-2 py-0.5 rounded-md border border-slate-300 bg-slate-50 tabular-nums"
                >
                  {ph}
                </span>
              ))}
            </div>
          )}
          {brand.hotelEmail && (
            <div
              className="text-[10px] font-semibold text-slate-600 [overflow-wrap:anywhere]"
              dir="ltr"
            >
              {brand.hotelEmail}
            </div>
          )}
          {title && (
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 pt-1 break-words">
              {title}
            </h2>
          )}
          {subtitle && <div className="text-xs text-slate-600 break-words">{subtitle}</div>}
          {serial && (
            <div className="text-xs font-bold font-mono-nums text-slate-800 break-all">
              {t.printRefPrefix} {serial}
            </div>
          )}
        </div>

        {/* End column: Hotel Map Location QR */}
        {hasAnyQr && (
          <div className="w-[68px] sm:w-[88px] print:w-[88px] [.report-capture-card_&]:w-[88px] shrink-0 text-center">
            {locationQrSrc ? (
              <>
                <img
                  src={locationQrSrc}
                  alt={t.printLocationQrAlt}
                  className="w-[64px] h-[64px] sm:w-[74px] sm:h-[74px] print:w-[74px] print:h-[74px] [.report-capture-card_&]:w-[74px] [.report-capture-card_&]:h-[74px] max-w-full object-contain mx-auto rounded-lg border border-slate-300 bg-white p-1"
                />
                <div className="text-[8.5px] sm:text-[9px] print:text-[9px] [.report-capture-card_&]:text-[9px] font-bold text-slate-600 mt-1 leading-tight">
                  {t.printLocationLabel}
                </div>
              </>
            ) : (
              <div className="w-full" />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export interface DynamicReceiptContent {
  title?: string;
  printedAt: string;
  rows: Array<{ label: string; value: string }>;
}

export type PrintPayload =
  | {
      kind: 'invoice';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      title: string;
      serial: string;
      printedAt: string;
      rows: Array<{ label: string; value: string }>;
      renderByLang?: (lang: AppLanguage) => DynamicReceiptContent;
      whatsappPhone?: string;
      fileName?: string;
    }
  | {
      kind: 'payment_receipt';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      title?: string;
      serial: string;
      printedAt: string;
      rows: Array<{ label: string; value: string }>;
      renderByLang?: (lang: AppLanguage) => DynamicReceiptContent;
      whatsappPhone?: string;
      fileName?: string;
    }
  | {
      kind: 'hotel_map';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      dateStr: string;
      dateMs?: number;
      whatsappPhone?: string;
      fileName?: string;
      stats: {
        total: number;
        available: number;
        occupied: number;
        reserved: number;
        cleaning: number;
        maintenance: number;
      };
      rooms: Array<{
        number: string;
        type: string;
        beds: string;
        status: string;
        category: 'occ' | 'res' | 'clean' | 'maint' | 'avail';
        subtitle?: string;
      }>;
    }
  | {
      kind: 'group_report';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      groupName: string;
      dateStr: string;
      dateMs?: number;
      nightsArr?: number[];
      whatsappPhone?: string;
      fileName?: string;
      rooms: Array<{
        number: string;
        type: string;
        guestName: string;
        guestsCount: number;
        nights: number;
        fromDate: string;
        toDate: string;
        personPrice?: number;
        nightlyRate?: number;
        roomTotal: number;
      }>;
      totalGuests: number;
      durationLabel: string;
      grandTotalAmount: number;
    }
  | {
      kind: 'checkout_report';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      fromDate: string;
      toDate: string;
      whatsappPhone?: string;
      fileName?: string;
      rooms: Array<{ room: string; count: number; totalAmount: number }>;
      grandTotalCount: number;
      grandTotalAmount: number;
      paymentSummary?: Record<string, number>;
      activeAdvanceSummary?: Record<string, number>;
      activeAdvanceTotal?: number;
    }
  | {
      kind: 'employee_profits_report';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      fromDate: string;
      toDate: string;
      whatsappPhone?: string;
      fileName?: string;
      employees: CheckoutReportEmployeeRow[];
      grandTotalCount: number;
      grandTotalAmount: number;
    }
  | {
      kind: 'net_profit_report';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      fromDate: string;
      toDate: string;
      whatsappPhone?: string;
      fileName?: string;
      grossRevenue: number;
      activeAdvanceTotal: number;
      totalExpenses: number;
      totalSalaries: number;
      totalAdvances: number;
      totalDeductions: number;
      profitBeforeTax: number;
      taxPercent: number;
      taxAmount: number;
      netProfit: number;
      expensesByCategory: ExpenseCategorySummary[];
      employeesCount: number;
      netMarginPercent: number;
    }
  | {
      kind: 'expenses_report';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      periodLabel: string;
      periodKind?: 'month' | 'all' | 'range';
      fromDate?: string;
      toDate?: string;
      whatsappPhone?: string;
      fileName?: string;
      totalExpenses: number;
      expensesCount: number;
      categoriesCount: number;
      expensesByCategory: ExpenseCategorySummary[];
      expenses: ExpenseRecord[];
    }
  | {
      kind: 'hr_report';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      whatsappPhone?: string;
      fileName?: string;
      employees: EmployeePublic[];
      hrEntries: HrEntry[];
      totalSalaries: number;
      totalAdvances: number;
      totalLeaveDays: number;
    }
  | {
      kind: 'voucher_receipt';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      whatsappPhone?: string;
      fileName?: string;
      voucher: VoucherRecord;
    }
  | {
      kind: 'vouchers_archive_report';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      periodLabel: string;
      periodKind?: 'month' | 'all';
      whatsappPhone?: string;
      fileName?: string;
      totalAmount: number;
      vouchers: VoucherRecord[];
    };

export interface PrintPreviewRequest {
  payload: PrintPayload;
  defaultAction: 'print' | 'share' | 'export';
  whatsappPhone?: string;
  fileName?: string;
  onShareError?: () => void;
}

export function resolvePrintPayloadForLang(payload: PrintPayload, targetLang: AppLanguage): PrintPayload {
  const targetI18n = getI18nForLang(targetLang);

  if (payload.kind === 'invoice') {
    const dyn = payload.renderByLang ? payload.renderByLang(targetLang) : null;
    return {
      ...payload,
      lang: targetLang,
      title: dyn?.title ?? payload.title,
      printedAt: dyn?.printedAt ?? payload.printedAt,
      rows: dyn?.rows ?? payload.rows,
    };
  }

  if (payload.kind === 'payment_receipt') {
    const dyn = payload.renderByLang ? payload.renderByLang(targetLang) : null;
    return {
      ...payload,
      lang: targetLang,
      title: dyn?.title ?? payload.title,
      printedAt: dyn?.printedAt ?? payload.printedAt,
      rows: dyn?.rows ?? payload.rows,
    };
  }

  if (payload.kind === 'hotel_map') {
    return {
      ...payload,
      lang: targetLang,
      dateStr: payload.dateMs
        ? new Date(payload.dateMs).toLocaleDateString(targetI18n.dateLocale)
        : payload.dateStr,
    };
  }

  if (payload.kind === 'group_report') {
    let durationLabel = payload.durationLabel;
    if (payload.nightsArr && payload.nightsArr.length > 0) {
      const uniq = Array.from(new Set(payload.nightsArr));
      durationLabel =
        uniq.length === 1
          ? `${uniq[0]} ${targetI18n.t.daysSuffix}`
          : targetI18n.tf('variedDuration', { list: payload.nightsArr.join(' / ') });
    }
    return {
      ...payload,
      lang: targetLang,
      dateStr: payload.dateMs
        ? new Date(payload.dateMs).toLocaleDateString(targetI18n.dateLocale)
        : payload.dateStr,
      durationLabel,
    };
  }

  if (payload.kind === 'expenses_report') {
    let periodLabel = payload.periodLabel;
    if (payload.periodKind === 'all') {
      periodLabel = targetI18n.t.expPeriodAll;
    } else if (payload.periodKind === 'month') {
      periodLabel = targetI18n.t.expPeriodThisMonth;
    } else if (payload.periodKind === 'range') {
      periodLabel = targetI18n.tf('printPeriodLine', {
        from: payload.fromDate || '—',
        to: payload.toDate || '—',
      });
    }
    return { ...payload, lang: targetLang, periodLabel };
  }

  if (payload.kind === 'vouchers_archive_report') {
    let periodLabel = payload.periodLabel;
    if (payload.periodKind === 'all') {
      periodLabel = targetI18n.t.expPeriodAll;
    } else if (payload.periodKind === 'month') {
      periodLabel = targetI18n.t.expPeriodThisMonth;
    }
    return { ...payload, lang: targetLang, periodLabel };
  }

  return { ...payload, lang: targetLang };
}

function buildFallbackTableForPayload(
  payload: PrintPayload,
  activeLang: AppLanguage
): TableReportPngOptions | undefined {
  const docI18n = getI18nForLang(activeLang);

  if (payload.kind === 'checkout_report') {
    return {
      brand: payload.brand,
      lang: activeLang,
      logoOnly: true,
      title: docI18n.t.printCheckoutHeader,
      subtitle: docI18n.tf('printPeriodLine', {
        from: payload.fromDate,
        to: payload.toDate,
      }),
      headers: [
        docI18n.t.adminColRoomShort,
        docI18n.t.adminColOccShort,
        docI18n.t.adminColAmtShort,
      ],
      rows: payload.rooms.map((row) => [
        row.room,
        String(row.count),
        `${row.totalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
      ]),
      footerRow: [
        docI18n.t.adminTotalShort,
        String(payload.grandTotalCount),
        `${payload.grandTotalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
      ],
    };
  }

  if (payload.kind === 'employee_profits_report') {
    const empList = payload.employees;
    const totalCash = empList.reduce(
      (sum, emp) => sum + Number(emp.byPayment?.['نقدي'] || 0),
      0
    );
    const totalOther = Math.max(0, payload.grandTotalAmount - totalCash);
    return {
      brand: payload.brand,
      lang: activeLang,
      logoOnly: true,
      title: docI18n.t.printEmpProfitsHeader,
      subtitle: docI18n.tf('printPeriodLine', {
        from: payload.fromDate,
        to: payload.toDate,
      }),
      summaryBoxes: [
        { label: docI18n.t.adminActiveStaffKpi, value: String(empList.length) },
        { label: docI18n.t.adminTotalOpsKpi, value: String(payload.grandTotalCount) },
        {
          label: docI18n.t.adminTotalProfitsKpi,
          value: `${payload.grandTotalAmount.toLocaleString()} ${docI18n.t.currencyIqd}`,
        },
      ],
      headers: [
        '#',
        docI18n.t.printColEmpName,
        docI18n.t.printColEmpOps,
        docI18n.trPayment('نقدي'),
        docI18n.t.printColEmpOtherPay,
        docI18n.t.acctEmpSalaryCol,
        docI18n.t.acctEmpAdvancesCol,
        docI18n.t.acctEmpLeavesCol,
        docI18n.t.printColEmpEarned,
      ],
      rows: empList.map((emp, idx) => {
        const cashVal = Number(emp.byPayment?.['نقدي'] || 0);
        const otherVal = Math.max(0, emp.totalAmount - cashVal);
        return [
          String(idx + 1),
          emp.name,
          String(emp.count),
          `${cashVal.toLocaleString()} ${docI18n.t.currencyIqd}`,
          `${otherVal.toLocaleString()} ${docI18n.t.currencyIqd}`,
          `${Number(emp.salary || 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
          `${Number(emp.advancesTotal || 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
          String(Number(emp.leaveDaysTotal || 0)),
          `${emp.totalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
        ];
      }),
      footerRow: [
        docI18n.t.printGrandTotalLabel,
        String(empList.length),
        String(payload.grandTotalCount),
        `${totalCash.toLocaleString()} ${docI18n.t.currencyIqd}`,
        `${totalOther.toLocaleString()} ${docI18n.t.currencyIqd}`,
        `${empList.reduce((s, e) => s + Number(e.salary || 0), 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
        `${empList.reduce((s, e) => s + Number(e.advancesTotal || 0), 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
        String(empList.reduce((s, e) => s + Number(e.leaveDaysTotal || 0), 0)),
        `${payload.grandTotalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
      ],
    };
  }

  if (payload.kind === 'net_profit_report') {
    return {
      brand: payload.brand,
      lang: activeLang,
      logoOnly: true,
      title: docI18n.t.printNetProfitHeader,
      subtitle: docI18n.tf('printPeriodLine', {
        from: payload.fromDate,
        to: payload.toDate,
      }),
      headers: [docI18n.t.acctIncomeStatementTitle, docI18n.t.printColAmount],
      rows: [
        [
          docI18n.t.acctGrossRevenue,
          `+ ${payload.grossRevenue.toLocaleString()} ${docI18n.t.currencyIqd}`,
        ],
        [
          docI18n.t.acctTotalExpenses,
          `- ${payload.totalExpenses.toLocaleString()} ${docI18n.t.currencyIqd}`,
        ],
        [
          docI18n.t.acctTotalSalaries,
          `- ${payload.totalSalaries.toLocaleString()} ${docI18n.t.currencyIqd}`,
        ],
        [
          docI18n.t.acctTotalAdvances,
          `- ${payload.totalAdvances.toLocaleString()} ${docI18n.t.currencyIqd}`,
        ],
        [
          docI18n.t.acctProfitBeforeTax,
          `${payload.profitBeforeTax.toLocaleString()} ${docI18n.t.currencyIqd}`,
        ],
        [
          docI18n.tf('acctTaxDeducted', { rate: payload.taxPercent }),
          `- ${payload.taxAmount.toLocaleString()} ${docI18n.t.currencyIqd}`,
        ],
      ],
      footerRow: [
        docI18n.t.acctFinalNetProfit,
        `${payload.netProfit.toLocaleString()} ${docI18n.t.currencyIqd}`,
      ],
    };
  }

  if (payload.kind === 'expenses_report') {
    return {
      brand: payload.brand,
      lang: activeLang,
      logoOnly: true,
      title: docI18n.t.printExpensesHeader,
      subtitle: payload.periodLabel,
      summaryBoxes: [
        {
          label: docI18n.t.acctTotalExpenses,
          value: `${payload.totalExpenses.toLocaleString()} ${docI18n.t.currencyIqd}`,
        },
        {
          label: docI18n.t.expSelectCategoryLabel,
          value: String(payload.categoriesCount),
        },
      ],
      headers: [
        docI18n.t.expSelectCategoryLabel,
        docI18n.t.printColAmount,
        docI18n.t.expDateLabel,
        docI18n.t.expNoteLabel,
      ],
      rows: payload.expenses.map((ex) => [
        ex.category,
        `${Number(ex.amount || 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
        ex.expenseDate,
        ex.note || '—',
      ]),
      footerRow: [
        docI18n.t.printGrandTotalLabel,
        `${payload.totalExpenses.toLocaleString()} ${docI18n.t.currencyDinar}`,
        String(payload.expenses.length),
        payload.periodLabel,
      ],
    };
  }

  if (payload.kind === 'hr_report') {
    return {
      brand: payload.brand,
      lang: activeLang,
      logoOnly: true,
      title: docI18n.t.printHrHeader,
      subtitle: payload.employees.map((e) => e.name).join(' · '),
      summaryBoxes: [
        {
          label: docI18n.t.hrTotalSalariesKpi,
          value: `${payload.totalSalaries.toLocaleString()} ${docI18n.t.currencyIqd}`,
        },
        {
          label: docI18n.t.hrTotalAdvancesKpi,
          value: `${payload.totalAdvances.toLocaleString()} ${docI18n.t.currencyIqd}`,
        },
        {
          label: docI18n.t.hrTotalLeavesKpi,
          value: String(payload.totalLeaveDays),
        },
      ],
      headers: [
        docI18n.t.hrSelectEmpLabel,
        docI18n.t.hrColSalary,
        docI18n.t.hrColAdvances,
        docI18n.t.hrColLeaves,
      ],
      rows: payload.employees.map((emp) => {
        const adv = payload.hrEntries
          .filter((e) => e.employeeName === emp.name && e.kind === 'advance')
          .reduce((s, e) => s + Number(e.amount || 0), 0);
        const lvs = payload.hrEntries
          .filter((e) => e.employeeName === emp.name && e.kind === 'leave')
          .reduce((s, e) => s + Number(e.leaveDays || 0), 0);
        return [
          emp.name,
          `${Math.round(Number(emp.salary || 0)).toLocaleString()} ${docI18n.t.currencyIqd}`,
          `${adv.toLocaleString()} ${docI18n.t.currencyIqd}`,
          String(lvs),
        ];
      }),
      footerRow: [
        docI18n.t.printGrandTotalLabel,
        `${payload.totalSalaries.toLocaleString()} ${docI18n.t.currencyIqd}`,
        `${payload.totalAdvances.toLocaleString()} ${docI18n.t.currencyIqd}`,
        String(payload.totalLeaveDays),
      ],
    };
  }

  if (payload.kind === 'vouchers_archive_report') {
    return {
      brand: payload.brand,
      lang: activeLang,
      logoOnly: true,
      title: docI18n.t.printVouchersArchiveHeader,
      subtitle: payload.periodLabel,
      summaryBoxes: [
        {
          label: docI18n.t.vchTotalKpi,
          value: `${payload.totalAmount.toLocaleString()} ${docI18n.t.currencyIqd}`,
        },
        {
          label: docI18n.tf('vchArchiveTitle', { count: payload.vouchers.length }),
          value: String(payload.vouchers.length),
        },
      ],
      headers: [
        docI18n.t.vchNumberCol,
        docI18n.t.vchPartyLabel,
        docI18n.t.expSelectCategoryLabel,
        docI18n.t.printColAmount,
        docI18n.t.expDateLabel,
      ],
      rows: payload.vouchers.map((v) => [
        v.voucherNumber,
        v.partyName,
        v.category,
        `${Math.round(Number(v.amount || 0)).toLocaleString()} ${docI18n.t.currencyIqd}`,
        v.voucherDate,
      ]),
      footerRow: [
        docI18n.t.printGrandTotalLabel,
        String(payload.vouchers.length),
        '—',
        `${payload.totalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
        payload.periodLabel,
      ],
    };
  }

  return undefined;
}

function getDefaultFileNameForPayload(payload: PrintPayload): string {
  if (payload.fileName) return payload.fileName;
  switch (payload.kind) {
    case 'invoice':
      return `invoice-${payload.serial || 'doc'}.png`;
    case 'payment_receipt':
      return `receipt-${payload.serial || 'doc'}.png`;
    case 'hotel_map':
      return 'hotel-map-report.png';
    case 'group_report':
      return `group-${payload.groupName}.png`;
    case 'checkout_report':
      return `revenue-${payload.fromDate}-to-${payload.toDate}.png`;
    case 'employee_profits_report':
      return `employee-profits-${payload.fromDate}-to-${payload.toDate}.png`;
    case 'net_profit_report':
      return `net-profit-${payload.fromDate}-to-${payload.toDate}.png`;
    case 'expenses_report':
      return `expenses-${payload.fromDate || 'all'}-to-${payload.toDate || 'now'}.png`;
    case 'hr_report':
      return 'staff-payroll-hr.png';
    case 'voucher_receipt':
      return `voucher-${payload.voucher.voucherNumber || payload.voucher.id}.png`;
    case 'vouchers_archive_report':
      return `vouchers-archive-${payload.periodKind || 'all'}.png`;
  }
}

export const PrintSheetContent: React.FC<{ payload: PrintPayload }> = ({ payload }) => {
  const { lang: appLang } = useI18n();
  const activeLang = payload.lang || appLang;
  const { t, tf, trPayment, trStatus, trType } = getI18nForLang(activeLang);

  return (
    <>
      {(payload.kind === 'invoice' || payload.kind === 'payment_receipt') && (
        <div className="max-w-lg mx-auto">
          <UnifiedPrintHeader
            brand={payload.brand}
            lang={activeLang}
            title={
              payload.kind === 'payment_receipt'
                ? payload.title || t.printDefaultReceiptTitle
                : payload.title
            }
            serial={payload.serial}
            compact
          />
          <div className="divide-y divide-dotted divide-slate-400">
            {payload.rows.map((r, i) => (
              <div key={i} className="flex justify-between items-baseline py-2 text-sm gap-4">
                <span className="font-bold text-slate-700">{r.label}</span>
                <span className="font-semibold text-slate-900 text-end tabular-nums">
                  {r.value}
                </span>
              </div>
            ))}
          </div>
          <div className="text-center mt-6 pt-3 border-t border-slate-300 space-y-1">
            <ProgramIconImg brand={payload.brand} className="program-footer-icon mx-auto" showSupportPhone />
            <div className="text-xs text-slate-600">{payload.printedAt}</div>
          </div>
        </div>
      )}

      {payload.kind === 'hotel_map' && (
        <div>
          <UnifiedPrintHeader
            brand={payload.brand}
            lang={activeLang}
            title={t.printHotelMapTitle}
            subtitle={tf('printDateLabel', { date: payload.dateStr })}
            compact
            logoOnly
          />
          <div className="grid grid-cols-6 gap-2 mb-4 text-center text-[11px] font-bold">
            <div className="border border-slate-300 rounded-lg p-2">
              {t.printStatsTotal} {payload.stats.total}
            </div>
            <div className="border border-emerald-500 bg-emerald-50 rounded-lg p-2 text-emerald-800">
              {t.printStatsAvail} {payload.stats.available}
            </div>
            <div className="border border-rose-500 bg-rose-50 rounded-lg p-2 text-rose-800">
              {t.printStatsOcc} {payload.stats.occupied}
            </div>
            <div className="border border-amber-500 bg-amber-50 rounded-lg p-2 text-amber-800">
              {t.printStatsRes} {payload.stats.reserved}
            </div>
            <div className="border border-sky-500 bg-sky-50 rounded-lg p-2 text-sky-800">
              {t.printStatsClean} {payload.stats.cleaning}
            </div>
            <div className="border border-slate-500 bg-slate-100 rounded-lg p-2 text-slate-800">
              {t.printStatsMaint} {payload.stats.maintenance}
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {payload.rooms.map((rm) => {
              const cls =
                rm.category === 'occ'
                  ? 'border-rose-500 bg-rose-50'
                  : rm.category === 'res'
                    ? 'border-amber-500 bg-amber-50'
                    : rm.category === 'clean'
                      ? 'border-sky-500 bg-sky-50'
                      : rm.category === 'maint'
                        ? 'border-slate-500 bg-slate-100'
                        : 'border-emerald-500 bg-emerald-50';
              return (
                <div key={rm.number} className={`rounded-lg border p-2 break-inside-avoid ${cls}`}>
                  <div className="flex justify-between items-center text-xs font-bold">
                    <span>
                      {t.publicRoomUnit} {rm.number}
                    </span>
                    <span>{trStatus(rm.status)}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1">
                    {trType(rm.type)} · {rm.beds}
                  </div>
                  {rm.subtitle && (
                    <div className="text-[10px] font-semibold text-slate-700 mt-0.5 truncate">
                      {rm.subtitle}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="text-center mt-4 pt-2 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" showSupportPhone />
          </div>
        </div>
      )}

      {payload.kind === 'group_report' && (
        <div>
          <UnifiedPrintHeader
            brand={payload.brand}
            lang={activeLang}
            title={tf('printGroupReportTitle', { name: payload.groupName })}
            subtitle={tf('printDateLabel', { date: payload.dateStr })}
            compact
          />
          <div className="grid grid-cols-3 gap-2.5">
            {payload.rooms.map((rm) => (
              <div
                key={`${rm.number}-${rm.guestName}`}
                className="border border-slate-800 bg-slate-50 rounded-lg p-2.5 break-inside-avoid text-xs space-y-1"
              >
                <div className="font-bold border-b border-slate-300 pb-1">
                  {t.publicRoomUnit} {rm.number}
                </div>
                <div>
                  <strong>{t.printGuestCol}</strong> {rm.guestName || '-'}
                </div>
                <div className="tabular-nums">
                  <strong>{t.printGuestsCol}</strong> {rm.guestsCount}
                </div>
                {(rm.fromDate || rm.toDate) && (
                  <div className="tabular-nums text-[10px] text-slate-700">
                    {formatDateWithWeekday(rm.fromDate, activeLang) || '-'} {t.printToWord}{' '}
                    {formatDateWithWeekday(rm.toDate, activeLang) || '-'}
                  </div>
                )}
                <div className="font-extrabold text-emerald-800 border-t border-slate-300 pt-1 tabular-nums">
                  {t.archRoomTotalShort} {rm.roomTotal.toLocaleString()} {t.currencyIqd}
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-2.5 mt-4 pt-3 border-t-2 border-slate-900 text-center text-xs font-bold">
            <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
              {t.printRoomsCountLine} {payload.rooms.length}
            </div>
            <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
              {t.printTotalGuestsLine} {payload.totalGuests}
            </div>
            <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
              {t.printDurationLine} {payload.durationLabel}
            </div>
            <div className="border border-emerald-700 rounded-lg p-2 bg-emerald-50 text-emerald-900 tabular-nums">
              {t.printGrandTotalLine} {payload.grandTotalAmount.toLocaleString()} {t.currencyIqd}
            </div>
          </div>
          <div className="text-center mt-4 pt-2 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" showSupportPhone />
          </div>
        </div>
      )}

      {payload.kind === 'checkout_report' && (
        <div className="space-y-2.5">
          <UnifiedPrintHeader
            brand={payload.brand}
            lang={activeLang}
            title={t.printCheckoutHeader}
            subtitle={tf('printPeriodLine', {
              from: formatDateWithWeekday(payload.fromDate, activeLang),
              to: formatDateWithWeekday(payload.toDate, activeLang),
            })}
            compact
            logoOnly
          />

          {payload.activeAdvanceTotal !== undefined && payload.activeAdvanceTotal > 0 && (
            <div className="rounded-lg border border-blue-300 bg-blue-50 p-2 text-[11px]">
              <div className="font-extrabold text-blue-900">
                {t.printAdvanceTitle}{' '}
                <span className="tabular-nums">
                  {payload.activeAdvanceTotal.toLocaleString()} {t.currencyIqd}
                </span>
              </div>
              {payload.activeAdvanceSummary && (
                <div className="flex flex-wrap gap-2.5 text-[10px] text-blue-800 mt-0.5">
                  {Object.entries(payload.activeAdvanceSummary)
                    .filter(([, val]) => val > 0)
                    .map(([k, val]) => (
                      <span key={k} className="tabular-nums font-bold">
                        {trPayment(k)}: {val.toLocaleString()} {t.currencyIqd}
                      </span>
                    ))}
                </div>
              )}
            </div>
          )}

          {payload.rooms.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5">
              <VerticalColumnChart
                title={t.chartPaymentMixTitle}
                items={['نقدي', 'FIB', 'Zaincash', 'Fastpay', 'Qcard', 'كروب / شركة'].map(
                  (k, idx) => ({
                    label: trPayment(k),
                    value: Number(payload.paymentSummary?.[k] || 0),
                    color: CHART_PALETTE[idx % CHART_PALETTE.length],
                  })
                )}
                currencySuffix={t.currencyIqd}
                printMode
              />
              <VerticalColumnChart
                title={t.chartRevenueByRoomTitle}
                items={payload.rooms.slice(0, 6).map((rm, idx) => ({
                  label: `${t.publicRoomUnit} ${rm.room}`,
                  value: rm.totalAmount,
                  color: CHART_PALETTE[idx % CHART_PALETTE.length],
                }))}
                currencySuffix={t.currencyIqd}
                printMode
              />
            </div>
          )}

          <table className="w-full border-collapse text-[11px] text-center">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-1.5 border border-slate-900">{t.printColRoomNo}</th>
                <th className="p-1.5 border border-slate-900">{t.printColOccCount}</th>
                <th className="p-1.5 border border-slate-900">{t.printColAmount}</th>
              </tr>
            </thead>
            <tbody>
              {payload.rooms.map((row) => (
                <tr key={row.room}>
                  <td className="p-1.5 border border-slate-300 font-bold">{row.room}</td>
                  <td className="p-1.5 border border-slate-300 tabular-nums">{row.count}</td>
                  <td className="p-1.5 border border-slate-300 tabular-nums">
                    {row.totalAmount.toLocaleString()} {t.currencyDinar}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-200 font-extrabold">
                <td className="p-1.5 border border-slate-400">{t.printGrandTotalLabel}</td>
                <td className="p-1.5 border border-slate-400 tabular-nums">
                  {payload.grandTotalCount}
                </td>
                <td className="p-1.5 border border-slate-400 tabular-nums">
                  {payload.grandTotalAmount.toLocaleString()} {t.currencyDinar}
                </td>
              </tr>
            </tfoot>
          </table>
          <div className="text-center pt-1.5 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" showSupportPhone />
          </div>
        </div>
      )}

      {payload.kind === 'employee_profits_report' && (
        <div className="space-y-2.5">
          <UnifiedPrintHeader
            brand={payload.brand}
            lang={activeLang}
            title={t.printEmpProfitsHeader}
            subtitle={tf('printPeriodLine', {
              from: formatDateWithWeekday(payload.fromDate, activeLang),
              to: formatDateWithWeekday(payload.toDate, activeLang),
            })}
            compact
            logoOnly
          />

          <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
            <div className="border border-slate-300 rounded-lg p-1.5 bg-slate-50">
              <div className="font-bold text-slate-600">{t.adminActiveStaffKpi}</div>
              <div className="font-extrabold text-slate-900 tabular-nums mt-0.5">
                {payload.employees.length}
              </div>
            </div>
            <div className="border border-slate-300 rounded-lg p-1.5 bg-slate-50">
              <div className="font-bold text-slate-600">{t.adminTotalOpsKpi}</div>
              <div className="font-extrabold text-slate-900 tabular-nums mt-0.5">
                {payload.grandTotalCount}
              </div>
            </div>
            <div className="border border-emerald-600 rounded-lg p-1.5 bg-emerald-50 text-emerald-900">
              <div className="font-bold">{t.adminTotalProfitsKpi}</div>
              <div className="font-extrabold tabular-nums mt-0.5">
                {payload.grandTotalAmount.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
          </div>

          {payload.employees.length > 0 && (
            <VerticalColumnChart
              title={t.chartEmpPerformanceTitle}
              primaryLegend={t.printColEmpEarned}
              secondaryLegend={trPayment('نقدي')}
              items={payload.employees.map((emp) => ({
                label: emp.name,
                value: emp.totalAmount,
                color: '#2563eb',
                secondaryValue: Number(emp.byPayment?.['نقدي'] || 0),
                secondaryColor: '#059669',
              }))}
              currencySuffix={t.currencyIqd}
              printMode
            />
          )}

          <table className="w-full border-collapse text-[11px] text-center">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-1.5 border border-slate-900 w-8">#</th>
                <th className="p-1.5 border border-slate-900">{t.printColEmpName}</th>
                <th className="p-1.5 border border-slate-900">{t.printColEmpOps}</th>
                <th className="p-1.5 border border-slate-900">{trPayment('نقدي')}</th>
                <th className="p-1.5 border border-slate-900">{t.printColEmpOtherPay}</th>
                <th className="p-1.5 border border-slate-900">{t.acctEmpSalaryCol}</th>
                <th className="p-1.5 border border-slate-900">{t.acctEmpAdvancesCol}</th>
                <th className="p-1.5 border border-slate-900">{t.acctEmpLeavesCol}</th>
                <th className="p-1.5 border border-slate-900">{t.printColEmpEarned}</th>
              </tr>
            </thead>
            <tbody>
              {payload.employees.map((emp, idx) => {
                const cashVal = Number(emp.byPayment?.['نقدي'] || 0);
                const otherVal = Math.max(0, emp.totalAmount - cashVal);
                return (
                  <tr key={emp.name}>
                    <td className="p-1.5 border border-slate-300 tabular-nums font-semibold text-slate-600">
                      {idx + 1}
                    </td>
                    <td className="p-1.5 border border-slate-300 font-bold">{emp.name}</td>
                    <td className="p-1.5 border border-slate-300 tabular-nums">{emp.count}</td>
                    <td className="p-1.5 border border-slate-300 tabular-nums">
                      {cashVal.toLocaleString()} {t.currencyIqd}
                    </td>
                    <td className="p-1.5 border border-slate-300 tabular-nums">
                      {otherVal.toLocaleString()} {t.currencyIqd}
                    </td>
                    <td className="p-1.5 border border-slate-300 tabular-nums">
                      {Number(emp.salary || 0).toLocaleString()} {t.currencyIqd}
                    </td>
                    <td className="p-1.5 border border-slate-300 tabular-nums">
                      {Number(emp.advancesTotal || 0).toLocaleString()} {t.currencyIqd}
                    </td>
                    <td className="p-1.5 border border-slate-300 tabular-nums">
                      {Number(emp.leaveDaysTotal || 0)}
                    </td>
                    <td className="p-1.5 border border-slate-300 tabular-nums font-extrabold text-emerald-800">
                      {emp.totalAmount.toLocaleString()} {t.currencyDinar}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              {(() => {
                const totalCash = payload.employees.reduce(
                  (sum, emp) => sum + Number(emp.byPayment?.['نقدي'] || 0),
                  0
                );
                const totalOther = Math.max(0, payload.grandTotalAmount - totalCash);
                const totalSal = payload.employees.reduce(
                  (sum, emp) => sum + Number(emp.salary || 0),
                  0
                );
                const totalAdv = payload.employees.reduce(
                  (sum, emp) => sum + Number(emp.advancesTotal || 0),
                  0
                );
                const totalLeaves = payload.employees.reduce(
                  (sum, emp) => sum + Number(emp.leaveDaysTotal || 0),
                  0
                );
                return (
                  <tr className="bg-slate-200 font-extrabold">
                    <td colSpan={2} className="p-1.5 border border-slate-400">
                      {t.printGrandTotalLabel}
                    </td>
                    <td className="p-1.5 border border-slate-400 tabular-nums">
                      {payload.grandTotalCount}
                    </td>
                    <td className="p-1.5 border border-slate-400 tabular-nums">
                      {totalCash.toLocaleString()} {t.currencyIqd}
                    </td>
                    <td className="p-1.5 border border-slate-400 tabular-nums">
                      {totalOther.toLocaleString()} {t.currencyIqd}
                    </td>
                    <td className="p-1.5 border border-slate-400 tabular-nums">
                      {totalSal.toLocaleString()} {t.currencyIqd}
                    </td>
                    <td className="p-1.5 border border-slate-400 tabular-nums">
                      {totalAdv.toLocaleString()} {t.currencyIqd}
                    </td>
                    <td className="p-1.5 border border-slate-400 tabular-nums">{totalLeaves}</td>
                    <td className="p-1.5 border border-slate-400 tabular-nums text-emerald-900">
                      {payload.grandTotalAmount.toLocaleString()} {t.currencyDinar}
                    </td>
                  </tr>
                );
              })()}
            </tfoot>
          </table>
          <div className="text-center pt-1.5 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" showSupportPhone />
          </div>
        </div>
      )}

      {payload.kind === 'net_profit_report' && (
        <div className="space-y-3">
          <UnifiedPrintHeader
            brand={payload.brand}
            lang={activeLang}
            title={t.printNetProfitHeader}
            subtitle={tf('printPeriodLine', {
              from: formatDateWithWeekday(payload.fromDate, activeLang),
              to: formatDateWithWeekday(payload.toDate, activeLang),
            })}
            compact
            logoOnly
          />

          <ProfitBridgeChart
            title={t.chartNetProfitBridgeTitle}
            bars={[
              { label: t.acctGrossRevenue, value: payload.grossRevenue, color: '#2563eb' },
              { label: t.acctTotalExpenses, value: payload.totalExpenses, color: '#e11d48' },
              { label: t.acctTotalSalaries, value: payload.totalSalaries, color: '#ea580c' },
              { label: t.acctTotalAdvances, value: payload.totalAdvances, color: '#d97706' },
              {
                label: tf('acctTaxDeducted', { rate: payload.taxPercent }),
                value: payload.taxAmount,
                color: '#475569',
              },
              {
                label: t.acctFinalNetProfit,
                value: Math.max(0, payload.netProfit),
                color: '#059669',
              },
            ]}
            currencySuffix={t.currencyIqd}
            printMode
          />

          <div>
            <div className="text-xs font-extrabold text-slate-900 mb-1.5">
              {t.acctIncomeStatementTitle}
            </div>
            <table className="w-full border-collapse text-xs">
              <tbody>
                <tr className="bg-slate-50">
                  <td className="p-1.5 border border-slate-300 font-bold">{t.acctGrossRevenue}</td>
                  <td className="p-1.5 border border-slate-300 text-end font-extrabold text-emerald-800 tabular-nums">
                    + {payload.grossRevenue.toLocaleString()} {t.currencyIqd}
                  </td>
                </tr>
                <tr>
                  <td className="p-1.5 border border-slate-300 font-semibold text-slate-700">
                    {t.acctTotalExpenses}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-end font-bold text-rose-700 tabular-nums">
                    - {payload.totalExpenses.toLocaleString()} {t.currencyIqd}
                  </td>
                </tr>
                <tr>
                  <td className="p-1.5 border border-slate-300 font-semibold text-slate-700">
                    {t.acctTotalSalaries} ({payload.employeesCount})
                  </td>
                  <td className="p-1.5 border border-slate-300 text-end font-bold text-rose-700 tabular-nums">
                    - {payload.totalSalaries.toLocaleString()} {t.currencyIqd}
                  </td>
                </tr>
                <tr>
                  <td className="p-1.5 border border-slate-300 font-semibold text-slate-700">
                    {t.acctTotalAdvances}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-end font-bold text-rose-700 tabular-nums">
                    - {payload.totalAdvances.toLocaleString()} {t.currencyIqd}
                  </td>
                </tr>
                <tr className="bg-slate-100 font-extrabold">
                  <td className="p-1.5 border border-slate-400">{t.acctProfitBeforeTax}</td>
                  <td className="p-1.5 border border-slate-400 text-end tabular-nums">
                    {payload.profitBeforeTax.toLocaleString()} {t.currencyIqd}
                  </td>
                </tr>
                <tr>
                  <td className="p-1.5 border border-slate-300 font-semibold text-amber-800">
                    {tf('acctTaxDeducted', { rate: payload.taxPercent })}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-end font-bold text-amber-800 tabular-nums">
                    - {payload.taxAmount.toLocaleString()} {t.currencyIqd}
                  </td>
                </tr>
                <tr className="bg-slate-900 text-white font-extrabold text-sm">
                  <td className="p-2 border border-slate-900">{t.acctFinalNetProfit}</td>
                  <td className="p-2 border border-slate-900 text-end tabular-nums">
                    {payload.netProfit.toLocaleString()} {t.currencyIqd}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="text-center pt-1.5 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" showSupportPhone />
          </div>
        </div>
      )}

      {payload.kind === 'expenses_report' && (
        <div className="space-y-3">
          <UnifiedPrintHeader
            brand={payload.brand}
            lang={activeLang}
            title={t.printExpensesHeader}
            subtitle={payload.periodLabel}
            compact
            logoOnly
          />

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="border border-rose-300 rounded-lg p-2 bg-rose-50 text-rose-900">
              <div className="font-bold">{t.acctTotalExpenses}</div>
              <div className="font-extrabold tabular-nums mt-0.5">
                {payload.totalExpenses.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="border border-slate-300 rounded-lg p-2 bg-slate-50">
              <div className="font-bold text-slate-600">
                {tf('expListTitle', { count: payload.expensesCount })}
              </div>
              <div className="font-extrabold tabular-nums mt-0.5">{payload.expensesCount}</div>
            </div>
            <div className="border border-slate-300 rounded-lg p-2 bg-slate-50">
              <div className="font-bold text-slate-600">{t.expSelectCategoryLabel}</div>
              <div className="font-extrabold tabular-nums mt-0.5">{payload.categoriesCount}</div>
            </div>
          </div>

          {payload.expensesByCategory.length > 0 && (
            <DonutBreakdownChart
              title={t.chartExpensesCatTitle}
              slices={payload.expensesByCategory.map((cat, idx) => ({
                label: cat.category,
                value: cat.totalAmount,
                color: CHART_PALETTE[idx % CHART_PALETTE.length],
              }))}
              centerLabel={t.acctTotalExpenses}
              centerValue={payload.totalExpenses.toLocaleString()}
              currencySuffix={t.currencyIqd}
              printMode
            />
          )}

          <table className="w-full border-collapse text-xs text-center">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-2 border border-slate-900 text-start">
                  {t.expSelectCategoryLabel}
                </th>
                <th className="p-2 border border-slate-900">{t.printColAmount}</th>
                <th className="p-2 border border-slate-900">{t.expDateLabel}</th>
                <th className="p-2 border border-slate-900 text-start">{t.expNoteLabel}</th>
              </tr>
            </thead>
            <tbody>
              {payload.expenses.map((ex) => (
                <tr key={ex.id}>
                  <td className="p-2 border border-slate-300 text-start font-bold">
                    {ex.category}
                  </td>
                  <td className="p-2 border border-slate-300 tabular-nums font-extrabold text-rose-800">
                    {Number(ex.amount || 0).toLocaleString()} {t.currencyDinar}
                  </td>
                  <td className="p-2 border border-slate-300 tabular-nums">
                    {formatDateWithWeekday(ex.expenseDate, activeLang)}
                  </td>
                  <td className="p-2 border border-slate-300 text-start">{ex.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="text-center pt-2 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" showSupportPhone />
          </div>
        </div>
      )}

      {payload.kind === 'hr_report' && (
        <div className="space-y-4">
          <UnifiedPrintHeader
            brand={payload.brand}
            lang={activeLang}
            title={t.printHrHeader}
            subtitle={payload.employees.map((e) => e.name).join(' · ')}
            compact
            logoOnly
          />

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="border border-blue-300 rounded-lg p-2 bg-blue-50 text-blue-900">
              <div className="font-bold">{t.hrTotalSalariesKpi}</div>
              <div className="font-extrabold tabular-nums mt-0.5">
                {payload.totalSalaries.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="border border-amber-300 rounded-lg p-2 bg-amber-50 text-amber-900">
              <div className="font-bold">{t.hrTotalAdvancesKpi}</div>
              <div className="font-extrabold tabular-nums mt-0.5">
                {payload.totalAdvances.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="border border-sky-300 rounded-lg p-2 bg-sky-50 text-sky-900">
              <div className="font-bold">{t.hrTotalLeavesKpi}</div>
              <div className="font-extrabold tabular-nums mt-0.5">{payload.totalLeaveDays}</div>
            </div>
          </div>

          {payload.employees.length > 0 && (
            <ComparisonBarChart
              title={t.chartPayrollAdvancesTitle}
              primaryLegend={t.hrColSalary}
              secondaryLegend={t.hrColAdvances}
              items={payload.employees.map((emp) => {
                const adv = payload.hrEntries
                  .filter((e) => e.employeeName === emp.name && e.kind === 'advance')
                  .reduce((s, e) => s + Number(e.amount || 0), 0);
                return {
                  label: emp.name,
                  value: Number(emp.salary || 0),
                  secondaryValue: adv,
                  color: '#2563eb',
                  secondaryColor: '#f59e0b',
                };
              })}
              currencySuffix={t.currencyIqd}
              printMode
            />
          )}

          <table className="w-full border-collapse text-xs text-center">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-2 border border-slate-900 text-start">{t.hrSelectEmpLabel}</th>
                <th className="p-2 border border-slate-900">{t.hrColSalary}</th>
                <th className="p-2 border border-slate-900">{t.hrColAdvances}</th>
                <th className="p-2 border border-slate-900">{t.hrColLeaves}</th>
              </tr>
            </thead>
            <tbody>
              {payload.employees.map((emp) => {
                const adv = payload.hrEntries
                  .filter((e) => e.employeeName === emp.name && e.kind === 'advance')
                  .reduce((s, e) => s + Number(e.amount || 0), 0);
                const lvs = payload.hrEntries
                  .filter((e) => e.employeeName === emp.name && e.kind === 'leave')
                  .reduce((s, e) => s + Number(e.leaveDays || 0), 0);
                return (
                  <tr key={emp.id || emp.name}>
                    <td className="p-2 border border-slate-300 text-start font-bold">{emp.name}</td>
                    <td className="p-2 border border-slate-300 tabular-nums font-bold">
                      {Number(emp.salary || 0).toLocaleString()} {t.currencyIqd}
                    </td>
                    <td className="p-2 border border-slate-300 tabular-nums text-amber-800 font-bold">
                      {adv.toLocaleString()} {t.currencyIqd}
                    </td>
                    <td className="p-2 border border-slate-300 tabular-nums">{lvs}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {payload.hrEntries.length > 0 && (
            <table className="w-full border-collapse text-xs text-center">
              <thead>
                <tr className="bg-slate-800 text-white">
                  <th className="p-2 border border-slate-800 text-start">{t.hrSelectEmpLabel}</th>
                  <th className="p-2 border border-slate-800">{t.adminColType}</th>
                  <th className="p-2 border border-slate-800">{t.printColAmount}</th>
                  <th className="p-2 border border-slate-800">{t.hrEntryDateLabel}</th>
                  <th className="p-2 border border-slate-800 text-start">{t.hrNoteLabel}</th>
                </tr>
              </thead>
              <tbody>
                {payload.hrEntries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="p-2 border border-slate-300 text-start font-bold">
                      {entry.employeeName}
                    </td>
                    <td className="p-2 border border-slate-300 font-bold">
                      {entry.kind === 'advance' ? t.hrKindAdvance : t.hrKindLeave}
                    </td>
                    <td className="p-2 border border-slate-300 tabular-nums font-bold">
                      {entry.kind === 'advance'
                        ? `${Number(entry.amount || 0).toLocaleString()} ${t.currencyIqd}`
                        : `${entry.leaveDays} ${t.hrColLeaves}`}
                    </td>
                    <td className="p-2 border border-slate-300 tabular-nums">
                      {entry.kind === 'leave' && entry.fromDate
                        ? `${formatDateWithWeekday(entry.fromDate, activeLang)} → ${formatDateWithWeekday(
                            entry.toDate || entry.fromDate,
                            activeLang
                          )}`
                        : formatDateWithWeekday(entry.entryDate, activeLang)}
                    </td>
                    <td className="p-2 border border-slate-300 text-start">{entry.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="text-center pt-2 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" showSupportPhone />
          </div>
        </div>
      )}

      {payload.kind === 'voucher_receipt' && (
        <div className="max-w-xl mx-auto border-2 border-slate-900 rounded-2xl p-5 sm:p-6 space-y-4 bg-white">
          {/* Focused Receipt Header: Logo -> Hotel Name -> Document No -> Date */}
          <div className="border-b-2 border-slate-900 pb-3 text-center space-y-1">
            <HotelLogo
              src={getEffectiveLogoSrc(payload.brand)}
              alt={payload.brand.hotelName}
              className="h-14 mb-1"
            />
            <div className="text-base sm:text-lg font-extrabold text-slate-900">
              {payload.brand.hotelName || t.defaultBrandTitle}
            </div>
            <div className="text-xs font-extrabold font-mono-nums text-slate-800">
              {t.printDocNumberLabel} {payload.voucher.voucherNumber}
            </div>
            <div className="text-xs font-bold tabular-nums text-slate-600">
              {formatDateWithWeekday(payload.voucher.voucherDate, activeLang)}
            </div>
          </div>

          <table className="w-full border-collapse text-xs sm:text-sm">
            <tbody>
              <tr>
                <td className="p-2.5 border border-slate-300 bg-slate-50 font-bold w-40">
                  {t.printVoucherPartyLabel}
                </td>
                <td className="p-2.5 border border-slate-300 font-extrabold text-slate-900">
                  {payload.voucher.partyName}
                </td>
              </tr>
              <tr>
                <td className="p-2.5 border border-slate-300 bg-slate-50 font-bold">
                  {t.printVoucherCategoryLabel}
                </td>
                <td className="p-2.5 border border-slate-300 font-bold text-slate-800">
                  {payload.voucher.category}
                </td>
              </tr>
              <tr>
                <td className="p-2.5 border border-slate-300 bg-emerald-50 font-bold text-emerald-950">
                  {t.printColAmount}
                </td>
                <td className="p-2.5 border border-slate-300 bg-emerald-50/70 font-extrabold tabular-nums text-emerald-950">
                  {Math.round(Number(payload.voucher.amount || 0)).toLocaleString()} {t.currencyDinar}
                </td>
              </tr>
              <tr>
                <td className="p-2.5 border border-slate-300 bg-slate-50 font-bold">
                  {t.printVoucherReasonLabel}
                </td>
                <td className="p-2.5 border border-slate-300 text-slate-800">
                  {payload.voucher.note || '—'}
                </td>
              </tr>
              <tr>
                <td className="p-2.5 border border-slate-300 bg-slate-50 font-bold">
                  {t.printVoucherIssuedByLabel}
                </td>
                <td className="p-2.5 border border-slate-300 font-semibold text-slate-700">
                  {payload.voucher.recordedBy || 'Admin'}
                </td>
              </tr>
            </tbody>
          </table>

          <div className="grid grid-cols-2 gap-6 pt-10 pb-2 text-center text-xs">
            <div>
              <div className="border-t-2 border-dotted border-slate-700 pt-2 font-extrabold text-slate-900">
                {t.printVoucherSigRecipient}
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">{payload.voucher.partyName}</div>
            </div>
            <div>
              <div className="border-t-2 border-dotted border-slate-700 pt-2 font-extrabold text-slate-900">
                {t.printVoucherSigAdmin}
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                {payload.voucher.recordedBy || 'Admin'}
              </div>
            </div>
          </div>

          <div className="text-center pt-2 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" showSupportPhone />
          </div>
        </div>
      )}

      {payload.kind === 'vouchers_archive_report' && (
        <div className="space-y-4">
          <UnifiedPrintHeader
            brand={payload.brand}
            lang={activeLang}
            title={t.printVouchersArchiveHeader}
            subtitle={payload.periodLabel}
            compact
            logoOnly
          />

          <div className="grid grid-cols-2 gap-2.5 text-center text-xs">
            <div className="border border-slate-300 rounded-lg p-2 bg-slate-50">
              <div className="font-bold text-slate-600">
                {tf('vchArchiveTitle', { count: payload.vouchers.length })}
              </div>
              <div className="font-extrabold tabular-nums mt-0.5">{payload.vouchers.length}</div>
            </div>
            <div className="border border-indigo-400 rounded-lg p-2 bg-indigo-50 text-indigo-950">
              <div className="font-bold">{t.vchTotalKpi}</div>
              <div className="font-extrabold tabular-nums mt-0.5">
                {payload.totalAmount.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
          </div>

          <table className="w-full border-collapse text-xs text-center">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-2 border border-slate-900">{t.vchNumberCol}</th>
                <th className="p-2 border border-slate-900 text-start">{t.vchPartyLabel}</th>
                <th className="p-2 border border-slate-900 text-start">
                  {t.expSelectCategoryLabel}
                </th>
                <th className="p-2 border border-slate-900">{t.printColAmount}</th>
                <th className="p-2 border border-slate-900">{t.expDateLabel}</th>
                <th className="p-2 border border-slate-900">{t.vchRecordedByCol}</th>
                <th className="p-2 border border-slate-900 text-start">{t.expNoteLabel}</th>
              </tr>
            </thead>
            <tbody>
              {payload.vouchers.map((v) => (
                <tr key={v.id}>
                  <td className="p-2 border border-slate-300 font-mono-nums font-bold">
                    {v.voucherNumber}
                  </td>
                  <td className="p-2 border border-slate-300 text-start font-bold">
                    {v.partyName}
                  </td>
                  <td className="p-2 border border-slate-300 text-start">{v.category}</td>
                  <td className="p-2 border border-slate-300 tabular-nums font-extrabold text-indigo-900">
                    {Math.round(Number(v.amount || 0)).toLocaleString()} {t.currencyDinar}
                  </td>
                  <td className="p-2 border border-slate-300 tabular-nums">
                    {formatDateWithWeekday(v.voucherDate, activeLang)}
                  </td>
                  <td className="p-2 border border-slate-300">{v.recordedBy}</td>
                  <td className="p-2 border border-slate-300 text-start">{v.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="text-center pt-2 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" showSupportPhone />
          </div>
        </div>
      )}
    </>
  );
};

export const PrintSheet: React.FC<{ payload: PrintPayload | null }> = ({ payload }) => {
  const { lang: appLang } = useI18n();
  if (!payload) return null;

  const activeLang = payload.lang || appLang;
  const { dir } = getI18nForLang(activeLang);

  return (
    <div id="direct-print-sheet" dir={dir} lang={activeLang} className="p-4 text-slate-900 bg-white">
      <PrintSheetContent payload={payload} />
    </div>
  );
};

export const PrintPreviewModal: React.FC<{
  request: PrintPreviewRequest | null;
  onClose: () => void;
  onConfirmPrint: (payload: PrintPayload) => void;
}> = ({ request, onClose, onConfirmPrint }) => {
  const { lang: appLang, t } = useI18n();
  const [previewLang, setPreviewLang] = useState<AppLanguage>(
    request?.payload.lang || appLang
  );
  const [sharing, setSharing] = useState(false);
  const previewCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (request) {
      setPreviewLang(request.payload.lang || appLang);
      setSharing(false);
    }
  }, [request, appLang]);

  useEffect(() => {
    if (!request) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [request, onClose]);

  if (!request) return null;

  const resolved = resolvePrintPayloadForLang(request.payload, previewLang);
  const docI18n = getI18nForLang(previewLang);
  const isReceiptKind =
    resolved.kind === 'invoice' ||
    resolved.kind === 'payment_receipt' ||
    resolved.kind === 'voucher_receipt';
  const sharePhone =
    request.whatsappPhone || resolved.whatsappPhone || resolved.brand.hotelPhone;
  const shareFileName = request.fileName || getDefaultFileNameForPayload(resolved);

  const handleConfirmShare = async () => {
    setSharing(true);
    try {
      let ok = false;
      if (resolved.kind === 'invoice' || resolved.kind === 'payment_receipt') {
        ok = await captureStructuredReceiptToPngAndShare({
          brand: resolved.brand,
          lang: previewLang,
          title:
            resolved.kind === 'payment_receipt'
              ? resolved.title || docI18n.t.printDefaultReceiptTitle
              : resolved.title,
          serial: resolved.serial,
          rows: resolved.rows,
          footerText: resolved.printedAt,
          showHeaderQrs: true,
          fileName: shareFileName,
          whatsappPhone: sharePhone,
        });
      } else {
        ok = await captureElementToPngAndShare(
          previewCardRef.current,
          shareFileName,
          sharePhone,
          buildFallbackTableForPayload(resolved, previewLang)
        );
      }
      if (!ok) {
        request.onShareError?.();
      }
    } catch {
      request.onShareError?.();
    } finally {
      setSharing(false);
    }
  };

  const handleConfirmPrint = () => {
    onConfirmPrint(resolved);
  };

  const previewTitle =
    request.defaultAction === 'share'
      ? t.adminSharePngBtn
      : request.defaultAction === 'export'
        ? t.exportPreviewBtn
        : t.print;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 backdrop-blur-xs p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full ${
          isReceiptKind ? 'max-w-xl' : 'max-w-4xl'
        } max-h-[94vh] flex flex-col rounded-[20px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`${
            request.defaultAction === 'share' ? 'btn-grad-success' : 'btn-grad-primary'
          } rounded-none flex items-center justify-between gap-2 px-4 sm:px-5 py-3 text-white shrink-0`}
        >
          <div className="flex items-center gap-2 font-extrabold text-sm">
            {request.defaultAction === 'share' ? (
              <Share2 className="w-4 h-4 shrink-0" />
            ) : request.defaultAction === 'export' ? (
              <FileOutput className="w-4 h-4 shrink-0" />
            ) : (
              <Printer className="w-4 h-4 shrink-0" />
            )}
            <span>{previewTitle}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Language Selector strictly inside preview */}
        <div className="px-3 sm:px-4 pt-3 shrink-0">
          <DocumentLangSelector value={previewLang} onChange={setPreviewLang} compact />
        </div>

        {/* Exact live preview matching PrintSheet & PNG output */}
        <div className="flex-1 overflow-auto p-3 sm:p-4">
          <div className="overflow-x-auto pb-1">
            <div
              ref={previewCardRef}
              dir={docI18n.dir}
              lang={previewLang}
              className={
                isReceiptKind
                  ? 'invoice-capture-card !mx-auto'
                  : 'report-capture-card !mx-auto'
              }
            >
              <PrintSheetContent payload={resolved} />
            </div>
          </div>
        </div>

        {/* Action footer: icons only on mobile, text labels on desktop */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="btn-grad-secondary px-4 min-h-[40px] text-xs"
          >
            {t.close}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={sharing}
              onClick={() => void handleConfirmShare()}
              aria-label={t.adminSharePngBtn}
              title={t.adminSharePngBtn}
              className={`btn-grad-success w-10 h-10 p-0 sm:w-auto sm:h-auto sm:px-4 sm:min-h-[40px] text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-55 ${
                request.defaultAction === 'share' ? 'ring-2 ring-emerald-400/60' : ''
              }`}
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{t.adminSharePngBtn}</span>
            </button>
            <button
              type="button"
              disabled={sharing}
              onClick={handleConfirmPrint}
              aria-label={t.print}
              title={t.print}
              className={`btn-grad-primary w-10 h-10 p-0 sm:w-auto sm:h-auto sm:px-4 sm:min-h-[40px] text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-55 ${
                request.defaultAction === 'print' ? 'ring-2 ring-sky-400/60' : ''
              }`}
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{t.print}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
