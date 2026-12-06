import React, { useMemo } from 'react';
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
}> = ({ brand, title, subtitle, serial, compact, logoOnly = false }) => {
  const phones = collectHotelUniquePhones(brand);
  const locationQrSrc = useMemo(() => {
    const mapUrl = String(brand.hotelMapUrl || '').trim();
    if (mapUrl && isSafeHttpUrl(mapUrl)) {
      const qr = generateQrPngDataUrl(mapUrl, 160);
      if (qr) return qr;
    }
    return String(brand.hotelLocationQr || '').trim();
  }, [brand.hotelMapUrl, brand.hotelLocationQr]);

  const barcodeSrc = String(brand.hotelBarcode || '').trim();

  if (logoOnly) {
    return (
      <div
        dir="rtl"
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
            المرجع: {serial}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className={`border-b-2 border-slate-900 ${compact ? 'pb-2.5 mb-3' : 'pb-3.5 mb-4'}`}
    >
      <div className="flex items-start justify-between gap-3">
        {/* Right column in RTL: Hotel Barcode */}
        <div className="w-[88px] shrink-0 text-center">
          {barcodeSrc ? (
            <>
              <img
                src={barcodeSrc}
                alt="باركود الفندق"
                referrerPolicy="no-referrer"
                className="w-[74px] h-[74px] object-contain mx-auto rounded-lg border border-slate-300 bg-white p-1"
              />
              <div className="text-[9px] font-bold text-slate-600 mt-1 leading-tight">
                الموقع الالكتروني والتواصل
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
            {brand.hotelName || 'rTm لإدارة الفنادق'}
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
              المرجع: {serial}
            </div>
          )}
        </div>

        {/* Left column in RTL: Hotel Map Location QR */}
        <div className="w-[88px] shrink-0 text-center">
          {locationQrSrc ? (
            <>
              <img
                src={locationQrSrc}
                alt="موقع الفندق"
                className="w-[74px] h-[74px] object-contain mx-auto rounded-lg border border-slate-300 bg-white p-1"
              />
              <div className="text-[9px] font-bold text-slate-600 mt-1 leading-tight">
                الموقع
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
      brand: HotelBrandInfo;
      title: string;
      serial: string;
      printedAt: string;
      rows: Array<{ label: string; value: string }>;
    }
  | {
      kind: 'payment_receipt';
      brand: HotelBrandInfo;
      title?: string;
      serial: string;
      printedAt: string;
      rows: Array<{ label: string; value: string }>;
    }
  | {
      kind: 'hotel_map';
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
      brand: HotelBrandInfo;
      fromDate: string;
      toDate: string;
      rooms: Array<{ room: string; count: number; totalAmount: number }>;
      grandTotalCount: number;
      grandTotalAmount: number;
      paymentSummary?: Record<string, number>;
      activeAdvanceSummary?: Record<string, number>;
      activeAdvanceTotal?: number;
    };

export const PrintSheet: React.FC<{ payload: PrintPayload | null }> = ({ payload }) => {
  if (!payload) return null;

  return (
    <div id="direct-print-sheet" dir="rtl" className="p-4 text-slate-900 bg-white">
      {(payload.kind === 'invoice' || payload.kind === 'payment_receipt') && (
        <div className="max-w-lg mx-auto">
          <UnifiedPrintHeader
            brand={payload.brand}
            title={
              payload.kind === 'payment_receipt'
                ? payload.title || 'سند قبض دفعة إقامة'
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
                <span className="font-semibold text-slate-900 text-left tabular-nums">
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
            title="خارطة حالة الغرف"
            subtitle={`التاريخ: ${payload.dateStr}`}
            compact
            logoOnly
          />
          <div className="grid grid-cols-6 gap-2 mb-4 text-center text-[11px] font-bold">
            <div className="border border-slate-300 rounded-lg p-2">
              الإجمالي: {payload.stats.total}
            </div>
            <div className="border border-emerald-500 bg-emerald-50 rounded-lg p-2 text-emerald-800">
              المتاحة: {payload.stats.available}
            </div>
            <div className="border border-rose-500 bg-rose-50 rounded-lg p-2 text-rose-800">
              المشغولة: {payload.stats.occupied}
            </div>
            <div className="border border-amber-500 bg-amber-50 rounded-lg p-2 text-amber-800">
              المحجوزة: {payload.stats.reserved}
            </div>
            <div className="border border-sky-500 bg-sky-50 rounded-lg p-2 text-sky-800">
              التنظيف: {payload.stats.cleaning}
            </div>
            <div className="border border-slate-500 bg-slate-100 rounded-lg p-2 text-slate-800">
              الصيانة: {payload.stats.maintenance}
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
                    <span>غرفة {rm.number}</span>
                    <span>{rm.status}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1">
                    {rm.type} · {rm.beds}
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
            title={`تقرير كروب: ${payload.groupName}`}
            subtitle={`التاريخ: ${payload.dateStr}`}
            compact
          />
          <div className="grid grid-cols-3 gap-2.5">
            {payload.rooms.map((rm) => (
              <div
                key={`${rm.number}-${rm.guestName}`}
                className="border border-slate-800 bg-slate-50 rounded-lg p-2.5 break-inside-avoid text-xs space-y-1"
              >
                <div className="flex justify-between font-bold border-b border-slate-300 pb-1">
                  <span>غرفة {rm.number}</span>
                  <span>{rm.type || ''}</span>
                </div>
                <div>
                  <strong>النزيل:</strong> {rm.guestName || '-'}
                </div>
                <div>
                  <strong>النزلاء:</strong> {rm.guestsCount} · <strong>الليالي:</strong>{' '}
                  {rm.nights}
                </div>
                <div className="text-slate-600">
                  {rm.fromDate || '-'} إلى {rm.toDate || '-'}
                </div>
                {rm.personPrice ? (
                  <div className="text-[11px] text-slate-700">
                    سعر الشخص/ليلة: {rm.personPrice.toLocaleString()} د.ع
                  </div>
                ) : null}
                <div className="font-extrabold text-emerald-800 border-t border-slate-300 pt-1 tabular-nums">
                  إجمالي الغرفة: {rm.roomTotal.toLocaleString()} د.ع
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-2.5 mt-4 pt-3 border-t-2 border-slate-900 text-center text-xs font-bold">
            <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
              عدد الغرف: {payload.rooms.length}
            </div>
            <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
              إجمالي النزلاء: {payload.totalGuests}
            </div>
            <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
              المدة: {payload.durationLabel}
            </div>
            <div className="border border-emerald-700 rounded-lg p-2 bg-emerald-50 text-emerald-900 tabular-nums">
              المجموع الكلي: {payload.grandTotalAmount.toLocaleString()} د.ع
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
            title="تقرير الإخلاءات والإيرادات وصندوق الدفع"
            subtitle={`الفترة من ${payload.fromDate} إلى ${payload.toDate}`}
            compact
          />

          {payload.paymentSummary && (
            <div className="mb-4 space-y-2">
              <div className="text-xs font-extrabold text-slate-800">
                توزيع الصندوق حسب طريقة الدفع (المغادرون):
              </div>
              <div className="grid grid-cols-6 gap-2 text-center text-[11px]">
                {['نقدي', 'FIB', 'Zaincash', 'Fastpay', 'Qcard', 'كروب / شركة'].map((k) => (
                  <div
                    key={k}
                    className="border border-slate-300 rounded-lg p-1.5 bg-slate-50"
                  >
                    <div className="font-bold text-slate-600">{k}</div>
                    <div className="font-extrabold text-slate-900 tabular-nums mt-0.5">
                      {(payload.paymentSummary?.[k] || 0).toLocaleString()} د.ع
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {payload.activeAdvanceTotal !== undefined && payload.activeAdvanceTotal > 0 && (
            <div className="mb-4 rounded-lg border border-blue-300 bg-blue-50 p-2.5 text-xs">
              <div className="font-extrabold text-blue-900 mb-1">
                الدفعات المستلمة مقدماً للنزلاء المقيمين حالياً:{' '}
                <span className="tabular-nums">
                  {payload.activeAdvanceTotal.toLocaleString()} د.ع
                </span>
              </div>
              {payload.activeAdvanceSummary && (
                <div className="flex flex-wrap gap-3 text-[11px] text-blue-800">
                  {Object.entries(payload.activeAdvanceSummary)
                    .filter(([, val]) => val > 0)
                    .map(([k, val]) => (
                      <span key={k} className="tabular-nums font-bold">
                        {k}: {val.toLocaleString()} د.ع
                      </span>
                    ))}
                </div>
              )}
            </div>
          )}

          <table className="w-full border-collapse text-xs text-center">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-2 border border-slate-900">رقم الغرفة</th>
                <th className="p-2 border border-slate-900">عدد الإشغالات</th>
                <th className="p-2 border border-slate-900">المبالغ المستحصلة</th>
              </tr>
            </thead>
            <tbody>
              {payload.rooms.map((row) => (
                <tr key={row.room}>
                  <td className="p-2 border border-slate-300 font-bold">{row.room}</td>
                  <td className="p-2 border border-slate-300 tabular-nums">{row.count}</td>
                  <td className="p-2 border border-slate-300 tabular-nums">
                    {row.totalAmount.toLocaleString()} دينار
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-200 font-extrabold">
                <td className="p-2 border border-slate-400">الإجمالي الكلي</td>
                <td className="p-2 border border-slate-400 tabular-nums">
                  {payload.grandTotalCount}
                </td>
                <td className="p-2 border border-slate-400 tabular-nums">
                  {payload.grandTotalAmount.toLocaleString()} دينار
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
