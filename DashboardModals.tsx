import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  Bookmark,
  Briefcase,
  Map as MapIcon,
  Printer,
  Search,
  Share2,
  UserMinus,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  calcNightsBetweenDates,
  captureElementToPngAndShare,
  computeStoredRoomPricing,
  hasBookingOverlap,
  parseNumericValue,
  SoundFX,
} from '../lib/utils';
import type {
  AppStateResponse,
  ArchivedGroupDetails,
  ArchivedGroupSummary,
  HotelBrandInfo,
  RoomData,
  UndoSnapshotPayload,
} from '../types';
import { type PrintPayload, UnifiedPrintHeader } from './PrintSheet';

/* 1. Transfer Occupied Guest Modal */
export const TransferGuestModal: React.FC<{
  open: boolean;
  rooms: RoomData[];
  onClose: () => void;
  onCaptureUndo: (payload: UndoSnapshotPayload, label: string) => void;
  onStateUpdated: (next: AppStateResponse) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}> = ({ open, rooms, onClose, onCaptureUndo, onStateUpdated, showAlert }) => {
  const occupied = rooms.filter((r) => String(r.status || '').trim() === 'مشغولة');
  const available = rooms.filter((r) => String(r.status || 'متاحة').trim() === 'متاحة');
  const [srcRow, setSrcRow] = useState<number>(0);
  const [dstRow, setDstRow] = useState<number>(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setSrcRow(occupied[0]?.rowIndex || 0);
      setDstRow(available[0]?.rowIndex || 0);
    }
  }, [open, rooms]);

  if (!open) return null;
  const selectedSrc = occupied.find((r) => r.rowIndex === srcRow);

  const handleConfirm = async () => {
    if (!srcRow || !dstRow || srcRow === dstRow) {
      return showAlert('تنبيه', 'اختر غرفة حالية وغرفة متاحة مختلفتين.', 'warn');
    }
    const srcRoom = rooms.find((r) => r.rowIndex === srcRow);
    const dstRoom = rooms.find((r) => r.rowIndex === dstRow);
    if (!srcRoom || !dstRoom) return;

    setBusy(true);
    try {
      onCaptureUndo(
        {
          type: 'multi_rooms_snapshot',
          roomsList: [
            { rowIndex: srcRoom.rowIndex, room: JSON.parse(JSON.stringify(srcRoom)) },
            { rowIndex: dstRoom.rowIndex, room: JSON.parse(JSON.stringify(dstRoom)) },
          ],
        },
        `تراجع عن نقل النزيل من ${srcRoom.number} إلى ${dstRoom.number}`
      );
      const next = await api.transferOccupiedGuest(srcRow, dstRow);
      SoundFX.playOperation();
      onStateUpdated(next);
      onClose();
      showAlert(
        'تم النقل',
        `تم نقل النزيل إلى الغرفة ${dstRoom.number} وتحويل الغرفة السابقة إلى (تحت التنظيف).`,
        'success'
      );
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر النقل.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="btn-grad-primary rounded-none flex items-center justify-between px-5 py-4 text-white">
          <div className="flex items-center gap-2 font-extrabold text-sm">
            <ArrowLeftRight className="w-4 h-4" />
            <span>نقل نزيل مقيم</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-sm">
          <div>
            <label className="block text-xs font-bold mb-1">الغرفة المشغولة الحالية</label>
            <select
              value={srcRow}
              onChange={(e) => setSrcRow(Number(e.target.value))}
              className="hotel-select w-full px-3.5 py-2.5"
            >
              {occupied.map((r) => (
                <option key={r.rowIndex} value={r.rowIndex}>
                  غرفة {r.number} — {r.guestName || '-'}
                  {r.companyName ? ` (${r.companyName})` : ''}
                </option>
              ))}
            </select>
          </div>
          {selectedSrc && (
            <div className="hotel-subtle-box p-3 text-xs space-y-1">
              <div>
                <strong>النزيل:</strong> {selectedSrc.guestName || '-'}
              </div>
              {selectedSrc.companyName && (
                <div>
                  <strong>الكروب:</strong> {selectedSrc.companyName}
                </div>
              )}
              <div>
                <strong>الفترة:</strong> {selectedSrc.fromDate || '-'} إلى{' '}
                {selectedSrc.toDate || '-'} ({selectedSrc.nights || '0'} ليالٍ)
              </div>
              <div>
                <strong>المتبقي:</strong>{' '}
                {parseNumericValue(selectedSrc.remainingAmount).toLocaleString()} دينار
              </div>
            </div>
          )}
          <div>
            <label className="block text-xs font-bold mb-1">الغرفة المتاحة للنقل إليها</label>
            <select
              value={dstRow}
              onChange={(e) => setDstRow(Number(e.target.value))}
              className="hotel-select w-full px-3.5 py-2.5"
            >
              {available.length === 0 ? (
                <option value={0}>لا توجد غرف متاحة حالياً</option>
              ) : (
                available.map((r) => (
                  <option key={r.rowIndex} value={r.rowIndex}>
                    غرفة {r.number} ({r.type} | {r.beds})
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="flex justify-between gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="btn-grad-secondary px-5 min-h-[42px] text-xs">
              إلغاء
            </button>
            <button
              type="button"
              disabled={busy || available.length === 0 || occupied.length === 0}
              onClick={handleConfirm}
              className="btn-grad-primary px-5 min-h-[42px] text-xs disabled:opacity-50"
            >
              تأكيد النقل
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* 2. Transfer Reservation Modal */
export const TransferReservationModal: React.FC<{
  open: boolean;
  rooms: RoomData[];
  onClose: () => void;
  onCaptureUndo: (payload: UndoSnapshotPayload, label: string) => void;
  onStateUpdated: (next: AppStateResponse) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}> = ({ open, rooms, onClose, onCaptureUndo, onStateUpdated, showAlert }) => {
  const reserved = rooms.filter((r) => r.hasBooking);
  const targets = rooms.filter(
    (r) => String(r.status || 'متاحة').trim() !== 'تحت الصيانة' && !r.hasBooking
  );
  const [srcRow, setSrcRow] = useState<number>(0);
  const [dstRow, setDstRow] = useState<number>(0);
  const [showConflictConfirm, setShowConflictConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setSrcRow(reserved[0]?.rowIndex || 0);
      setDstRow(targets[0]?.rowIndex || 0);
      setShowConflictConfirm(false);
    }
  }, [open, rooms]);

  if (!open) return null;
  const selectedSrc = reserved.find((r) => r.rowIndex === srcRow);
  const selectedDst = targets.find((r) => r.rowIndex === dstRow);

  const executeTransfer = async () => {
    if (!selectedSrc || !selectedDst) return;
    setShowConflictConfirm(false);
    setBusy(true);
    try {
      onCaptureUndo(
        {
          type: 'multi_rooms_snapshot',
          roomsList: [
            { rowIndex: selectedSrc.rowIndex, room: JSON.parse(JSON.stringify(selectedSrc)) },
            { rowIndex: selectedDst.rowIndex, room: JSON.parse(JSON.stringify(selectedDst)) },
          ],
        },
        `تراجع عن نقل الحجز من ${selectedSrc.number} إلى ${selectedDst.number}`
      );
      const next = await api.transferRoomReservation(selectedSrc.rowIndex, selectedDst.rowIndex);
      SoundFX.playOperation();
      onStateUpdated(next);
      onClose();
      showAlert('تم النقل', `تم نقل الحجز إلى الغرفة ${selectedDst.number}.`, 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر نقل الحجز.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = () => {
    if (!srcRow || !dstRow || srcRow === dstRow) {
      return showAlert('تنبيه', 'اختر غرفة محجوزة وغرفة هدف مختلفتين.', 'warn');
    }
    if (!selectedSrc || !selectedDst) return;

    if (String(selectedDst.status || '').trim() === 'مشغولة') {
      const hasOverlap =
        !selectedSrc.bookingFrom ||
        !selectedSrc.bookingTo ||
        !selectedDst.fromDate ||
        !selectedDst.toDate ||
        hasBookingOverlap(
          selectedDst.fromDate,
          selectedDst.toDate,
          selectedSrc.bookingFrom,
          selectedSrc.bookingTo
        );
      if (hasOverlap) {
        setShowConflictConfirm(true);
        return;
      }
    }
    executeTransfer();
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        onClick={onClose}
      >
        <div
          className="w-full max-w-md rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="btn-grad-warning rounded-none flex items-center justify-between px-5 py-4">
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <Bookmark className="w-4 h-4" />
              <span>نقل حجز مسبق</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] min-w-[34px] rounded-lg bg-black/15 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-5 space-y-4 text-sm">
            <div>
              <label className="block text-xs font-bold mb-1">الغرفة المحجوزة</label>
              <select
                value={srcRow}
                onChange={(e) => setSrcRow(Number(e.target.value))}
                className="hotel-select w-full px-3.5 py-2.5"
              >
                {reserved.map((r) => (
                  <option key={r.rowIndex} value={r.rowIndex}>
                    غرفة {r.number} — {r.bookingCustomer || '-'}
                  </option>
                ))}
              </select>
            </div>
            {selectedSrc && (
              <div className="hotel-subtle-box p-3 text-xs space-y-1">
                <div>
                  <strong>الزبون:</strong> {selectedSrc.bookingCustomer || '-'}
                </div>
                <div>
                  <strong>الجوال:</strong> {selectedSrc.bookingPhone || '-'}
                </div>
                <div>
                  <strong>الفترة:</strong> {selectedSrc.bookingFrom || '-'} إلى{' '}
                  {selectedSrc.bookingTo || '-'}
                </div>
                <div>
                  <strong>العربون:</strong>{' '}
                  {parseNumericValue(selectedSrc.bookingDeposit).toLocaleString()} دينار
                </div>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold mb-1">
                الغرفة الوجهة لنقل الحجز (متاحة أو مشغولة)
              </label>
              <select
                value={dstRow}
                onChange={(e) => setDstRow(Number(e.target.value))}
                className="hotel-select w-full px-3.5 py-2.5"
              >
                {targets.length === 0 ? (
                  <option value={0}>لا توجد غرف مناسبة لنقل الحجز</option>
                ) : (
                  targets.map((r) => (
                    <option key={r.rowIndex} value={r.rowIndex}>
                      غرفة {r.number} ({r.type} | {r.status || 'متاحة'}
                      {r.status === 'مشغولة' ? ` — ${r.guestName || 'مقيم'}` : ''})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div className="flex justify-between gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="btn-grad-secondary px-5 min-h-[42px] text-xs"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={busy || targets.length === 0 || reserved.length === 0}
                onClick={handleConfirm}
                className="btn-grad-warning px-5 min-h-[42px] text-xs disabled:opacity-50"
              >
                تأكيد نقل الحجز
              </button>
            </div>
          </div>
        </div>
      </div>

      {showConflictConfirm && selectedDst && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl">
            <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
            <h4 className="font-extrabold text-base">تعارض مع إقامة حالية</h4>
            <p className="text-xs text-[var(--theme-text-muted)] leading-relaxed">
              الغرفة المستهدفة ({selectedDst.number}) مشغولة حالياً (
              {selectedDst.guestName || 'نزيل مقيم'}) وفترة الحجز تتداخل مع الإقامة الحالية أو لم
              تُحدد التواريخ بالكامل. هل تريد تخطي التنبيه وتثبيت نقل الحجز؟
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={executeTransfer}
                className="btn-grad-warning min-h-[42px] text-xs"
              >
                تخطي وتثبيت النقل
              </button>
              <button
                type="button"
                onClick={() => setShowConflictConfirm(false)}
                className="btn-grad-secondary min-h-[42px] text-xs"
              >
                تراجع
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

/* 3. Group Checkout Modal */
export const GroupCheckoutModal: React.FC<{
  open: boolean;
  rooms: RoomData[];
  actorName: string;
  onClose: () => void;
  onCaptureUndo: (payload: UndoSnapshotPayload, label: string) => void;
  onStateUpdated: (next: AppStateResponse) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}> = ({ open, rooms, actorName, onClose, onCaptureUndo, onStateUpdated, showAlert }) => {
  const occupiedByCompany: Record<string, RoomData[]> = {};
  rooms.forEach((r) => {
    const c = String(r.companyName || '').trim();
    if (r.status === 'مشغولة' && c) {
      occupiedByCompany[c] = occupiedByCompany[c] || [];
      occupiedByCompany[c].push(r);
    }
  });
  const companies = Object.keys(occupiedByCompany);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setSelected(companies[0] || '');
  }, [open, rooms]);

  if (!open) return null;
  const matched = occupiedByCompany[selected] || [];
  const totalAmount = matched.reduce((acc, r) => acc + computeStoredRoomPricing(r).finalTotal, 0);

  const handleConfirm = async () => {
    if (!selected || matched.length === 0) return;
    const checkoutStamp = `${actorName} (إخلاء كروب ${selected} - ${new Date().toLocaleString('ar-IQ')})`;
    setBusy(true);
    try {
      onCaptureUndo(
        {
          type: 'multi_rooms_snapshot',
          companyName: selected,
          checkoutStamp,
          roomsList: matched.map((r) => ({
            rowIndex: r.rowIndex,
            room: JSON.parse(JSON.stringify(r)),
          })),
        },
        `تراجع عن إخلاء ${selected}`
      );
      const next = await api.checkoutCompanyGroupRooms(selected, checkoutStamp);
      SoundFX.playOperation();
      onStateUpdated(next);
      onClose();
      showAlert(
        'تم الإخلاء',
        `تم إخلاء غرف (${selected}) وترحيلها للأرشيف وتحويلها إلى (تحت التنظيف).`,
        'success'
      );
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر الإخلاء الجماعي.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="btn-grad-danger rounded-none flex items-center justify-between px-5 py-4 text-white">
          <div className="flex items-center gap-2 font-extrabold text-sm">
            <UserMinus className="w-4 h-4" />
            <span>إخلاء جماعي لكروب / شركة</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-sm">
          <div>
            <label className="block text-xs font-bold mb-1">الشركة أو الكروب</label>
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              className="hotel-select w-full px-3.5 py-2.5"
            >
              {companies.length === 0 ? (
                <option value="">لا توجد كروبات مشغولة حالياً</option>
              ) : (
                companies.map((c) => (
                  <option key={c} value={c}>
                    {c} ({occupiedByCompany[c].length} غرف)
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="hotel-subtle-box p-3.5 text-xs space-y-1.5">
            <div className="font-bold text-rose-600 dark:text-rose-400">
              إخلاء ({matched.length}) غرفة وترحيلها للأرشيف:
            </div>
            <div>
              <strong>الغرف:</strong> {matched.map((r) => r.number).join('، ') || '-'}
            </div>
            {totalAmount > 0 && (
              <div className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                إجمالي حساب الكروب: {totalAmount.toLocaleString()} دينار
              </div>
            )}
            <div className="text-[11px] text-[var(--theme-text-muted)]">
              ستتحول الغرف المخلاة تلقائياً إلى حالة (تحت التنظيف).
            </div>
          </div>
          <div className="flex justify-between gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="btn-grad-secondary px-5 min-h-[42px] text-xs"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={busy || matched.length === 0}
              onClick={handleConfirm}
              className="btn-grad-danger px-5 min-h-[42px] text-xs disabled:opacity-50"
            >
              تأكيد الإخلاء الجماعي
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* 4. Hotel Map & Status Report Modal */
export const HotelMapModal: React.FC<{
  open: boolean;
  rooms: RoomData[];
  brand: HotelBrandInfo;
  onClose: () => void;
  onPrint: (payload: PrintPayload) => void;
}> = ({ open, rooms, brand, onClose, onPrint }) => {
  const captureRef = useRef<HTMLDivElement>(null);
  if (!open) return null;

  const stats = {
    total: rooms.length,
    available: rooms.filter((r) => String(r.status || 'متاحة').trim() === 'متاحة').length,
    occupied: rooms.filter((r) => String(r.status || '').trim() === 'مشغولة').length,
    reserved: rooms.filter((r) => r.hasBooking).length,
    cleaning: rooms.filter((r) => String(r.status || '').trim() === 'تحت التنظيف').length,
    maintenance: rooms.filter((r) => String(r.status || '').trim() === 'تحت الصيانة').length,
  };

  const mappedRooms = rooms.map((r) => {
    const st = String(r.status || 'متاحة').trim();
    const isMaint = st === 'تحت الصيانة';
    const isClean = st === 'تحت التنظيف';
    const isOcc = st === 'مشغولة';
    const isRes = !isMaint && !isClean && !isOcc && r.hasBooking;

    const category: 'occ' | 'res' | 'clean' | 'maint' | 'avail' = isMaint
      ? 'maint'
      : isClean
        ? 'clean'
        : isOcc
          ? 'occ'
          : isRes
            ? 'res'
            : 'avail';

    const label = isMaint
      ? 'صيانة'
      : isClean
        ? 'تنظيف'
        : isOcc
          ? 'مشغولة'
          : isRes
            ? 'محجوزة'
            : 'متاحة';

    const subtitle = isOcc
      ? r.companyName
        ? `${r.guestName || ''} (${r.companyName})`
        : r.guestName || ''
      : r.bookingCustomer
        ? `حجز: ${r.bookingCustomer}`
        : '';

    return {
      number: r.number,
      type: r.type,
      beds: r.beds,
      status: label,
      category,
      subtitle,
      guestName: r.guestName,
      bookingCustomer: r.bookingCustomer,
    };
  });

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="w-full sm:max-w-5xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-5 py-4 bg-[#0f172a] text-white">
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <MapIcon className="w-4 h-4 text-amber-400" />
              <span>خارطة وتقرير حالة الغرف</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-5 overflow-y-auto space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-center">
              <div className="p-2.5 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                <div className="text-[11px] text-[var(--theme-text-muted)] font-bold">الإجمالي</div>
                <div className="text-xl font-extrabold text-[var(--theme-accent-primary)] tabular-nums">
                  {stats.total}
                </div>
              </div>
              <div className="p-2.5 rounded-xl border border-emerald-500 bg-emerald-50 dark:bg-emerald-950/35">
                <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  المتاحة
                </div>
                <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {stats.available}
                </div>
              </div>
              <div className="p-2.5 rounded-xl border border-rose-500 bg-rose-50 dark:bg-rose-950/35">
                <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  المشغولة
                </div>
                <div className="text-xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                  {stats.occupied}
                </div>
              </div>
              <div className="p-2.5 rounded-xl border border-amber-500 bg-amber-50 dark:bg-amber-950/35">
                <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  المحجوزة
                </div>
                <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  {stats.reserved}
                </div>
              </div>
              <div className="p-2.5 rounded-xl border border-sky-500 bg-sky-50 dark:bg-sky-950/35">
                <div className="text-[11px] font-bold text-sky-700 dark:text-sky-300">تنظيف</div>
                <div className="text-xl font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                  {stats.cleaning}
                </div>
              </div>
              <div className="p-2.5 rounded-xl border border-slate-500 bg-slate-100 dark:bg-slate-800/50">
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  صيانة
                </div>
                <div className="text-xl font-extrabold text-slate-700 dark:text-slate-300 tabular-nums">
                  {stats.maintenance}
                </div>
              </div>
            </div>

            <div>
              <h6 className="font-bold text-sm mb-3">مخطط الغرف:</h6>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                {mappedRooms.map((rm) => {
                  const tileCls =
                    rm.category === 'occ'
                      ? 'tile-occupied'
                      : rm.category === 'res'
                        ? 'tile-reserved'
                        : rm.category === 'clean'
                          ? 'tile-cleaning'
                          : rm.category === 'maint'
                            ? 'tile-maintenance'
                            : 'tile-available';
                  return (
                    <div key={rm.number} className={`map-tile ${tileCls} text-xs space-y-1`}>
                      <div className="flex justify-between items-center font-extrabold">
                        <span>{rm.number}</span>
                        <span>{rm.status}</span>
                      </div>
                      <div className="text-[11px] text-[var(--theme-text-muted)]">
                        {rm.type} · {rm.beds}
                      </div>
                      {rm.subtitle && (
                        <div className="font-bold truncate text-[11px]">{rm.subtitle}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
            <button
              type="button"
              onClick={onClose}
              className="btn-grad-secondary px-4 min-h-[40px] text-xs"
            >
              إغلاق
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  captureElementToPngAndShare(
                    captureRef.current,
                    'hotel-map-report.png',
                    brand.hotelPhone
                  )
                }
                className="btn-grad-success px-4 min-h-[40px] text-xs"
              >
                <Share2 className="w-4 h-4" />
                <span>مشاركة</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onPrint({
                    kind: 'hotel_map',
                    brand,
                    dateStr: new Date().toLocaleDateString('ar-IQ'),
                    stats,
                    rooms: mappedRooms,
                  })
                }
                className="btn-grad-primary px-4 min-h-[40px] text-xs"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Off-screen PNG capture */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
        <div ref={captureRef} dir="rtl" className="report-capture-card">
          <UnifiedPrintHeader
            brand={brand}
            title="تقرير خارطة حالة الغرف"
            subtitle={`التاريخ: ${new Date().toLocaleDateString('ar-IQ')}`}
            compact
            logoOnly
          />
          <div className="grid grid-cols-6 gap-2 mb-4 text-center text-[11px] font-bold">
            <div className="border border-slate-300 rounded-lg p-2">الإجمالي: {stats.total}</div>
            <div className="border border-emerald-500 bg-emerald-50 rounded-lg p-2 text-emerald-800">
              المتاحة: {stats.available}
            </div>
            <div className="border border-rose-500 bg-rose-50 rounded-lg p-2 text-rose-800">
              المشغولة: {stats.occupied}
            </div>
            <div className="border border-amber-500 bg-amber-50 rounded-lg p-2 text-amber-800">
              المحجوزة: {stats.reserved}
            </div>
            <div className="border border-sky-500 bg-sky-50 rounded-lg p-2 text-sky-800">
              التنظيف: {stats.cleaning}
            </div>
            <div className="border border-slate-500 bg-slate-100 rounded-lg p-2 text-slate-800">
              الصيانة: {stats.maintenance}
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {mappedRooms.map((rm) => {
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
                <div key={rm.number} className={`rounded-lg border p-2 text-xs ${cls}`}>
                  <div className="flex justify-between font-bold">
                    <span>غرفة {rm.number}</span>
                    <span>{rm.status}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {rm.type} · {rm.beds}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
};

/* 5. Active Company Group Report Modal */
export const CompanyGroupReportModal: React.FC<{
  open: boolean;
  groupName: string;
  rooms: RoomData[];
  brand: HotelBrandInfo;
  onClose: () => void;
  onPrint: (payload: PrintPayload) => void;
}> = ({ open, groupName, rooms, brand, onClose, onPrint }) => {
  const captureRef = useRef<HTMLDivElement>(null);
  if (!open || !groupName || groupName === 'ALL') return null;

  const groupRooms = rooms.filter((r) => String(r.companyName || '').trim() === groupName);
  let totalGuests = 0;
  let grandTotalAmount = 0;
  const nightsArr: number[] = [];

  const mapped = groupRooms.map((r) => {
    const p = computeStoredRoomPricing(r);
    totalGuests += p.guestsCount;
    grandTotalAmount += p.finalTotal;
    nightsArr.push(p.nights);
    return {
      number: r.number,
      type: r.type,
      guestName: r.guestName,
      guestsCount: p.guestsCount,
      nights: p.nights,
      fromDate: r.fromDate,
      toDate: r.toDate,
      personPrice: p.personPrice,
      nightlyRate: p.nightlyRate,
      roomTotal: p.finalTotal,
    };
  });

  const uniq = Array.from(new Set(nightsArr));
  const durationLabel =
    uniq.length === 1 ? `${uniq[0]} أيام` : `مختلفة (${nightsArr.join(' / ')})`;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        onClick={onClose}
      >
        <div
          className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="btn-grad-info rounded-none flex items-center justify-between px-5 py-4 text-white">
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <Briefcase className="w-4 h-4" />
              <span>تصدير تقرير الكروب</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[32px] min-w-[32px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-6 text-center space-y-4">
            <p className="font-extrabold text-base mb-1">اختر صيغة التصدير: {groupName}</p>
            <p className="text-xs text-[var(--theme-text-muted)] tabular-nums">
              عدد الغرف: {mapped.length} · إجمالي النزلاء: {totalGuests}
              {grandTotalAmount > 0 ? ` · الإجمالي: ${grandTotalAmount.toLocaleString()} د.ع` : ''}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPrint({
                    kind: 'group_report',
                    brand,
                    groupName,
                    dateStr: new Date().toLocaleDateString('ar-IQ'),
                    rooms: mapped,
                    totalGuests,
                    durationLabel,
                    grandTotalAmount,
                  });
                }}
                className="btn-grad-primary min-h-[42px] text-xs"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await captureElementToPngAndShare(
                    captureRef.current,
                    `group-${groupName}.png`,
                    brand.hotelPhone
                  );
                  onClose();
                }}
                className="btn-grad-success min-h-[42px] text-xs"
              >
                <Share2 className="w-4 h-4" />
                <span>مشاركة</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Off-screen PNG capture */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
        <div ref={captureRef} dir="rtl" className="report-capture-card">
          <UnifiedPrintHeader
            brand={brand}
            title={`تقرير كروب: ${groupName}`}
            subtitle={`التاريخ: ${new Date().toLocaleDateString('ar-IQ')}`}
            compact
          />
          <div className="grid grid-cols-3 gap-2.5">
            {mapped.map((rm) => (
              <div
                key={rm.number}
                className="border border-slate-800 bg-slate-50 rounded-lg p-2.5 text-xs space-y-1"
              >
                <div className="flex justify-between font-bold border-b border-slate-300 pb-1">
                  <span>غرفة {rm.number}</span>
                  <span>{rm.type}</span>
                </div>
                <div>
                  <strong>النزيل:</strong> {rm.guestName || '-'}
                </div>
                <div>
                  <strong>النزلاء:</strong> {rm.guestsCount} · <strong>الليالي:</strong> {rm.nights}
                </div>
                <div className="text-slate-600">
                  {rm.fromDate || '-'} إلى {rm.toDate || '-'}
                </div>
                <div className="font-extrabold text-emerald-800 border-t border-slate-300 pt-1 tabular-nums">
                  إجمالي الغرفة: {rm.roomTotal.toLocaleString()} د.ع
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-2.5 mt-4 pt-3 border-t-2 border-slate-900 text-center text-xs font-bold">
            <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
              عدد الغرف: {mapped.length}
            </div>
            <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
              إجمالي النزلاء: {totalGuests}
            </div>
            <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
              المدة: {durationLabel}
            </div>
            <div className="border border-emerald-700 rounded-lg p-2 bg-emerald-50 text-emerald-900 tabular-nums">
              المجموع الكلي: {grandTotalAmount.toLocaleString()} د.ع
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

/* 6. Archived Company Groups Modal */
export const ArchivedGroupsModal: React.FC<{
  open: boolean;
  brand: HotelBrandInfo;
  onClose: () => void;
  onPrint: (payload: PrintPayload) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}> = ({ open, brand, onClose, onPrint, showAlert }) => {
  const [groups, setGroups] = useState<ArchivedGroupSummary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState('');
  const [captureData, setCaptureData] = useState<{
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
      roomTotal: number;
    }>;
    totalGuests: number;
    durationLabel: string;
    grandTotalAmount: number;
  } | null>(null);

  const captureRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    api
      .getArchivedCompanyGroups()
      .then((res) => setGroups(res.groups || []))
      .catch((err) =>
        showAlert('خطأ', err instanceof Error ? err.message : 'تعذر تحميل أرشيف الكروبات.', 'error')
      )
      .finally(() => setLoading(false));
  }, [open, showAlert]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) =>
      `${g.companyName} ${g.fromDate} ${g.toDate} ${g.checkoutDay}`.toLowerCase().includes(q)
    );
  }, [groups, search]);

  if (!open) return null;

  const prepareGroupReport = async (g: ArchivedGroupSummary) => {
    const details: ArchivedGroupDetails = await api.getArchivedCompanyGroupDetails(
      g.companyName,
      g.checkoutDay
    );
    let totalGuests = 0;
    let grandTotalAmount = 0;
    const nightsArr: number[] = [];
    const mapped = (details.rooms || []).map((rm) => {
      const n = Math.max(0, rm.nights || calcNightsBetweenDates(rm.fromDate, rm.toDate));
      const guests = Math.max(1, rm.guestsCount || 1);
      const total = Math.max(0, rm.totalAmount || 0);
      totalGuests += guests;
      grandTotalAmount += total;
      nightsArr.push(n);
      return {
        number: rm.number,
        type: rm.type || '',
        guestName: rm.guestName || '-',
        guestsCount: guests,
        nights: n,
        fromDate: rm.fromDate || '-',
        toDate: rm.toDate || '-',
        personPrice: rm.groupPersonPrice || 0,
        roomTotal: total,
      };
    });
    const uniq = Array.from(new Set(nightsArr));
    const durationLabel =
      uniq.length === 1 ? `${uniq[0]} أيام` : `مختلفة (${nightsArr.join(' / ')})`;

    return {
      groupName: details.companyName,
      dateStr: details.checkoutDay || new Date().toLocaleDateString('ar-IQ'),
      rooms: mapped,
      totalGuests,
      durationLabel,
      grandTotalAmount,
    };
  };

  const handleAction = async (g: ArchivedGroupSummary, mode: 'print' | 'share') => {
    setBusyKey(`${mode}-${g.groupKey}`);
    try {
      const data = await prepareGroupReport(g);
      if (mode === 'print') {
        onPrint({
          kind: 'group_report',
          brand,
          groupName: data.groupName,
          dateStr: data.dateStr,
          rooms: data.rooms,
          totalGuests: data.totalGuests,
          durationLabel: data.durationLabel,
          grandTotalAmount: data.grandTotalAmount,
        });
      } else {
        setCaptureData(data);
        setTimeout(async () => {
          await captureElementToPngAndShare(
            captureRef.current,
            `archive-group-${data.groupName}.png`,
            brand.hotelPhone
          );
          setBusyKey('');
        }, 90);
        return;
      }
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر تحميل تفاصيل الكروب.', 'error');
    }
    setBusyKey('');
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="w-full sm:max-w-3xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="btn-grad-teal rounded-none flex items-center justify-between px-5 py-4 text-white">
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <Archive className="w-4 h-4" />
              <span>أرشيف فواتير الكروبات والشركات ({groups.length})</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 border-b border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--theme-text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث باسم الشركة / الكروب أو تاريخ الإخلاء..."
                className="hotel-input w-full pr-10 pl-4 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="p-4 overflow-y-auto space-y-2.5">
            {loading ? (
              <div className="py-10 text-center text-xs text-[var(--theme-text-muted)]">
                جاري تحميل أرشيف الكروبات...
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--theme-text-muted)]">
                لا توجد كروبات مؤرشفة مطابقة للبحث.
              </div>
            ) : (
              filtered.map((g) => (
                <div
                  key={g.groupKey}
                  className="hotel-subtle-box p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="text-sm font-extrabold">{g.companyName}</div>
                    <div className="text-[var(--theme-text-muted)] tabular-nums">
                      الفترة: {g.fromDate || '-'} ← {g.toDate || '-'} · تاريخ الإخلاء:{' '}
                      <strong>{g.checkoutDay || '-'}</strong>
                    </div>
                    <div className="flex flex-wrap gap-3 font-bold tabular-nums pt-0.5">
                      <span>الغرف: {g.roomCount}</span>
                      <span>النزلاء: {g.totalGuests}</span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        الإجمالي: {g.totalAmount.toLocaleString()} د.ع
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => handleAction(g, 'print')}
                      className="btn-grad-primary min-h-[38px] px-3 text-xs disabled:opacity-50"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>طباعة</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => handleAction(g, 'share')}
                      className="btn-grad-success min-h-[38px] px-3 text-xs disabled:opacity-50"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>مشاركة</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="px-5 py-3 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] flex justify-end">
            <button type="button" onClick={onClose} className="btn-grad-secondary px-5 py-2 text-xs">
              إغلاق
            </button>
          </div>
        </div>
      </div>

      {/* Off-screen PNG capture for Archived Group */}
      {captureData && (
        <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
          <div ref={captureRef} dir="rtl" className="report-capture-card">
            <UnifiedPrintHeader
              brand={brand}
              title={`تقرير أرشيف كروب: ${captureData.groupName}`}
              subtitle={`تاريخ الإخلاء: ${captureData.dateStr}`}
              compact
            />
            <div className="grid grid-cols-3 gap-2.5">
              {captureData.rooms.map((rm) => (
                <div
                  key={`${rm.number}-${rm.guestName}`}
                  className="border border-slate-800 bg-slate-50 rounded-lg p-2.5 text-xs space-y-1"
                >
                  <div className="flex justify-between font-bold border-b border-slate-300 pb-1">
                    <span>غرفة {rm.number}</span>
                    <span>{rm.type}</span>
                  </div>
                  <div>
                    <strong>النزيل:</strong> {rm.guestName}
                  </div>
                  <div>
                    <strong>النزلاء:</strong> {rm.guestsCount} · <strong>الليالي:</strong>{' '}
                    {rm.nights}
                  </div>
                  <div className="text-slate-600">
                    {rm.fromDate} إلى {rm.toDate}
                  </div>
                  <div className="font-extrabold text-emerald-800 border-t border-slate-300 pt-1 tabular-nums">
                    الإجمالي: {rm.roomTotal.toLocaleString()} د.ع
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-2.5 mt-4 pt-3 border-t-2 border-slate-900 text-center text-xs font-bold">
              <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
                عدد الغرف: {captureData.rooms.length}
              </div>
              <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
                إجمالي النزلاء: {captureData.totalGuests}
              </div>
              <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
                المدة: {captureData.durationLabel}
              </div>
              <div className="border border-emerald-700 rounded-lg p-2 bg-emerald-50 text-emerald-900 tabular-nums">
                المجموع: {captureData.grandTotalAmount.toLocaleString()} د.ع
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
