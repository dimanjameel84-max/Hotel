import React, { useMemo } from 'react';
import { type AppLanguage, getI18nForLang, useI18n } from '../lib/i18n';
import {
  collectHotelUniquePhones,
  formatDateWithWeekday,
  generateQrPngDataUrl,
  getEffectiveLogoSrc,
  isSafeHttpUrl,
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
import { HotelLogo, ProgramIconImg } from './ShellComponents';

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

export type PrintPayload =
  | {
      kind: 'invoice';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      title: string;
      serial: string;
      printedAt: string;
      rows: Array<{ label: string; value: string }>;
    }
  | {
      kind: 'payment_receipt';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      title?: string;
      serial: string;
      printedAt: string;
      rows: Array<{ label: string; value: string }>;
    }
  | {
      kind: 'hotel_map';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      dateStr: string;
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
      voucher: VoucherRecord;
    }
  | {
      kind: 'vouchers_archive_report';
      lang?: AppLanguage;
      brand: HotelBrandInfo;
      periodLabel: string;
      totalAmount: number;
      vouchers: VoucherRecord[];
    };

export const PrintSheet: React.FC<{ payload: PrintPayload | null }> = ({ payload }) => {
  const { lang: appLang } = useI18n();
  if (!payload) return null;

  const activeLang = payload.lang || appLang;
  const { dir, t, tf, trPayment, trStatus, trType } = getI18nForLang(activeLang);

  return (
    <div id="direct-print-sheet" dir={dir} lang={activeLang} className="p-4 text-slate-900 bg-white">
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
            logoOnly={payload.kind === 'payment_receipt'}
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
    </div>
  );
};
