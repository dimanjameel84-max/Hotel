import React, { useMemo } from 'react';
import { type AppLanguage, getI18nForLang, useI18n } from '../lib/i18n';
import {
  collectHotelUniquePhones,
  generateQrPngDataUrl,
  getEffectiveLogoSrc,
  isSafeHttpUrl,
} from '../lib/utils';
import type { HotelBrandInfo } from '../types';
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
    return (
      <div
        dir={dir}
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

  return (
    <div
      dir={dir}
      className={`border-b-2 border-slate-900 ${compact ? 'pb-2.5 mb-3' : 'pb-3.5 mb-4'}`}
    >
      <div className="flex items-start justify-between gap-3">
        {/* Start column: Hotel Barcode */}
        <div className="w-[88px] shrink-0 text-center">
          {barcodeSrc ? (
            <>
              <img
                src={barcodeSrc}
                alt={t.printHotelBarcodeAlt}
                referrerPolicy="no-referrer"
                className="w-[74px] h-[74px] object-contain mx-auto rounded-lg border border-slate-300 bg-white p-1"
              />
              <div className="text-[9px] font-bold text-slate-600 mt-1 leading-tight">
                {t.printWebsiteContact}
              </div>
            </>
          ) : (
            <div className="w-[74px]" />
          )}
        </div>

        {/* Center column: Logo + Name + Contact */}
        <div className="flex-1 text-center space-y-1">
          <HotelLogo
            src={getEffectiveLogoSrc(brand)}
            alt={brand.hotelName}
            className={compact ? 'h-12 mb-1' : 'h-14 mb-1'}
          />
          <div className="text-base sm:text-lg font-extrabold text-slate-900">
            {brand.hotelName || t.defaultBrandTitle}
          </div>
          {brand.hotelAddress && (
            <div className="text-[11px] font-semibold text-slate-700">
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
            <div className="text-[10px] font-semibold text-slate-600" dir="ltr">
              {brand.hotelEmail}
            </div>
          )}
          {title && (
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 pt-1">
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

        {/* End column: Hotel Map Location QR */}
        <div className="w-[88px] shrink-0 text-center">
          {locationQrSrc ? (
            <>
              <img
                src={locationQrSrc}
                alt={t.printLocationQrAlt}
                className="w-[74px] h-[74px] object-contain mx-auto rounded-lg border border-slate-300 bg-white p-1"
              />
              <div className="text-[9px] font-bold text-slate-600 mt-1 leading-tight">
                {t.printLocationLabel}
              </div>
            </>
          ) : (
            <div className="w-[74px]" />
          )}
        </div>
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
      rows: Array<{ employeeName: string; operationsCount: number; totalAmount: number }>;
      grandTotalCount: number;
      grandTotalAmount: number;
    };

export const PrintSheet: React.FC<{ payload: PrintPayload | null }> = ({ payload }) => {
  const { lang: appLang } = useI18n();
  if (!payload) return null;

  const activeLang = payload.lang || appLang;
  const { dir, t, tf, trPayment, trStatus, trType } = getI18nForLang(activeLang);

  return (
    <div id="direct-print-sheet" dir={dir} className="p-4 text-slate-900 bg-white">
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
            <ProgramIconImg brand={payload.brand} className="program-footer-icon mx-auto" />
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
            <ProgramIconImg className="program-footer-icon mx-auto" />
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
                <div className="flex justify-between font-bold border-b border-slate-300 pb-1">
                  <span>
                    {t.publicRoomUnit} {rm.number}
                  </span>
                  <span>{rm.type ? trType(rm.type) : ''}</span>
                </div>
                <div>
                  <strong>{t.printGuestCol}</strong> {rm.guestName || '-'}
                </div>
                <div>
                  <strong>{t.printGuestsCol}</strong> {rm.guestsCount} ·{' '}
                  <strong>{t.printNightsCol}</strong> {rm.nights}
                </div>
                <div className="text-slate-600">
                  {rm.fromDate || '-'} {t.printToWord} {rm.toDate || '-'}
                </div>
                {rm.personPrice ? (
                  <div className="text-[11px] text-slate-700">
                    {t.printPersonRateLine} {rm.personPrice.toLocaleString()} {t.currencyIqd}
                  </div>
                ) : null}
                <div className="font-extrabold text-emerald-800 border-t border-slate-300 pt-1 tabular-nums">
                  {t.printRoomTotalLine} {rm.roomTotal.toLocaleString()} {t.currencyIqd}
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
            <ProgramIconImg className="program-footer-icon mx-auto" />
          </div>
        </div>
      )}

      {payload.kind === 'checkout_report' && (
        <div>
          <UnifiedPrintHeader
            brand={payload.brand}
            lang={activeLang}
            title={t.printCheckoutHeader}
            subtitle={tf('printPeriodLine', { from: payload.fromDate, to: payload.toDate })}
            compact
            logoOnly
          />

          {payload.paymentSummary && (
            <div className="mb-4 space-y-2">
              <div className="text-xs font-extrabold text-slate-800">{t.printPayDistTitle}</div>
              <div className="grid grid-cols-6 gap-2 text-center text-[11px]">
                {['نقدي', 'FIB', 'Zaincash', 'Fastpay', 'Qcard', 'كروب / شركة'].map((k) => (
                  <div
                    key={k}
                    className="border border-slate-300 rounded-lg p-1.5 bg-slate-50"
                  >
                    <div className="font-bold text-slate-600">{trPayment(k)}</div>
                    <div className="font-extrabold text-slate-900 tabular-nums mt-0.5">
                      {(payload.paymentSummary?.[k] || 0).toLocaleString()} {t.currencyIqd}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {payload.activeAdvanceTotal !== undefined && payload.activeAdvanceTotal > 0 && (
            <div className="mb-4 rounded-lg border border-blue-300 bg-blue-50 p-2.5 text-xs">
              <div className="font-extrabold text-blue-900 mb-1">
                {t.printAdvanceTitle}{' '}
                <span className="tabular-nums">
                  {payload.activeAdvanceTotal.toLocaleString()} {t.currencyIqd}
                </span>
              </div>
              {payload.activeAdvanceSummary && (
                <div className="flex flex-wrap gap-3 text-[11px] text-blue-800">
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

          <table className="w-full border-collapse text-xs text-center">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-2 border border-slate-900">{t.printColRoomNo}</th>
                <th className="p-2 border border-slate-900">{t.printColOccCount}</th>
                <th className="p-2 border border-slate-900">{t.printColAmount}</th>
              </tr>
            </thead>
            <tbody>
              {payload.rooms.map((row) => (
                <tr key={row.room}>
                  <td className="p-2 border border-slate-300 font-bold">{row.room}</td>
                  <td className="p-2 border border-slate-300 tabular-nums">{row.count}</td>
                  <td className="p-2 border border-slate-300 tabular-nums">
                    {row.totalAmount.toLocaleString()} {t.currencyDinar}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-200 font-extrabold">
                <td className="p-2 border border-slate-400">{t.printGrandTotalLabel}</td>
                <td className="p-2 border border-slate-400 tabular-nums">
                  {payload.grandTotalCount}
                </td>
                <td className="p-2 border border-slate-400 tabular-nums">
                  {payload.grandTotalAmount.toLocaleString()} {t.currencyDinar}
                </td>
              </tr>
            </tfoot>
          </table>
          <div className="text-center mt-4 pt-2 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" />
          </div>
        </div>
      )}

      {payload.kind === 'employee_profits_report' && (
        <div>
          <UnifiedPrintHeader
            brand={payload.brand}
            lang={activeLang}
            title={t.printEmpProfitsHeader}
            subtitle={tf('printPeriodLine', { from: payload.fromDate, to: payload.toDate })}
            compact
            logoOnly
          />

          <table className="w-full border-collapse text-xs text-center">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-2 border border-slate-900">{t.printColEmployee}</th>
                <th className="p-2 border border-slate-900">{t.printColOperations}</th>
                <th className="p-2 border border-slate-900">{t.printColAmount}</th>
              </tr>
            </thead>
            <tbody>
              {payload.rows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="p-4 border border-slate-300 text-slate-500">
                    {t.adminNoEmployees}
                  </td>
                </tr>
              ) : (
                payload.rows.map((row) => (
                  <tr key={row.employeeName}>
                    <td className="p-2 border border-slate-300 font-bold">{row.employeeName}</td>
                    <td className="p-2 border border-slate-300 tabular-nums">{row.operationsCount}</td>
                    <td className="p-2 border border-slate-300 tabular-nums">
                      {row.totalAmount.toLocaleString()} {t.currencyDinar}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-200 font-extrabold">
                <td className="p-2 border border-slate-400">{t.printGrandTotalLabel}</td>
                <td className="p-2 border border-slate-400 tabular-nums">
                  {payload.grandTotalCount}
                </td>
                <td className="p-2 border border-slate-400 tabular-nums">
                  {payload.grandTotalAmount.toLocaleString()} {t.currencyDinar}
                </td>
              </tr>
            </tfoot>
          </table>

          <div className="text-center mt-4 pt-2 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" />
          </div>
        </div>
      )}
    </div>
  );
};
