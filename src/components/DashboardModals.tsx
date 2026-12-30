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
import { type AppLanguage, getI18nForLang, useI18n } from '../lib/i18n';
import {
  calcNightsBetweenDates,
  captureElementToPngAndShare,
  computeStoredRoomPricing,
  formatDateWithWeekday,
  formatFloorLabel,
  hasBookingOverlap,
  normalizeFloorValue,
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
import { DocumentLangSelector, ProgramIconImg } from './ShellComponents';

/* 1. Transfer Occupied Guest Modal */
export const TransferGuestModal: React.FC<{
  open: boolean;
  rooms: RoomData[];
  initialSrcRow?: number;
  onClose: () => void;
  onCaptureUndo: (payload: UndoSnapshotPayload, label: string) => void;
  onStateUpdated: (next: AppStateResponse) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}> = ({ open, rooms, initialSrcRow, onClose, onCaptureUndo, onStateUpdated, showAlert }) => {
  const { lang, t, tf, trType, trError } = useI18n();
  const floorTag = (floor?: string) => {
    const f = normalizeFloorValue(floor);
    if (!f) return '';
    return ` [${formatFloorLabel(f, {
      ground: t.adminFloorGround,
      mezzanine: t.adminFloorMezzanine,
      floorPrefix: t.adminFloorPrefix,
      unassigned: t.adminFloorUnassigned,
    })}]`;
  };
  const occupied = rooms.filter((r) => String(r.status || '').trim() === 'مشغولة');
  const available = rooms.filter((r) => String(r.status || 'متاحة').trim() === 'متاحة');
  const [srcRow, setSrcRow] = useState<number>(0);
  const [dstRow, setDstRow] = useState<number>(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      const matchedSrc =
        initialSrcRow && occupied.some((r) => r.rowIndex === initialSrcRow)
          ? initialSrcRow
          : occupied[0]?.rowIndex || 0;
      setSrcRow(matchedSrc);
      setDstRow(available[0]?.rowIndex || 0);
    }
  }, [open, rooms, initialSrcRow]);

  if (!open) return null;
  const selectedSrc = occupied.find((r) => r.rowIndex === srcRow);

  const handleConfirm = async () => {
    if (!srcRow || !dstRow || srcRow === dstRow) {
      return showAlert(t.notice, t.trGuestSelectDiff, 'warn');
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
        tf('trGuestUndoLabel', { src: srcRoom.number, dst: dstRoom.number })
      );
      const next = await api.transferOccupiedGuest(srcRow, dstRow);
      SoundFX.playOperation();
      onStateUpdated(next);
      onClose();
      showAlert(t.rmMovedTitle, tf('trGuestSuccessMsg', { dst: dstRoom.number }), 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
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
            <span>{t.trGuestModalHeader}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-sm">
          <div>
            <label className="block text-xs font-bold mb-1">{t.trGuestCurrRoomLabel}</label>
            <select
              value={srcRow}
              onChange={(e) => setSrcRow(Number(e.target.value))}
              className="hotel-select w-full px-3.5 py-2.5"
            >
              {occupied.map((r) => (
                <option key={r.rowIndex} value={r.rowIndex}>
                  {t.publicRoomUnit} {r.number}{floorTag(r.floor)} — {r.guestName || '-'}
                  {r.companyName ? ` (${r.companyName})` : ''}
                </option>
              ))}
            </select>
          </div>
          {selectedSrc && (
            <div className="hotel-subtle-box p-3 text-xs space-y-1">
              <div>
                <strong>{t.dashGuestPrefix}</strong> {selectedSrc.guestName || '-'}
              </div>
              {selectedSrc.companyName && (
                <div>
                  <strong>{t.rmCompanyGroupLabel}:</strong> {selectedSrc.companyName}
                </div>
              )}
              <div>
                <strong>{t.trGuestPeriodLabel}</strong>{' '}
                {formatDateWithWeekday(selectedSrc.fromDate, lang) || '-'} {t.printToWord}{' '}
                {formatDateWithWeekday(selectedSrc.toDate, lang) || '-'} ({selectedSrc.nights || '0'}{' '}
                {t.nightsUnit})
              </div>
              <div>
                <strong>{t.dashRemainingPrefix}</strong>{' '}
                {parseNumericValue(selectedSrc.remainingAmount).toLocaleString()} {t.currencyDinar}
              </div>
            </div>
          )}
          <div>
            <label className="block text-xs font-bold mb-1">{t.trGuestTargetRoomLabel}</label>
            <select
              value={dstRow}
              onChange={(e) => setDstRow(Number(e.target.value))}
              className="hotel-select w-full px-3.5 py-2.5"
            >
              {available.length === 0 ? (
                <option value={0}>{t.trGuestNoAvailOpt}</option>
              ) : (
                available.map((r) => (
                  <option key={r.rowIndex} value={r.rowIndex}>
                    {t.publicRoomUnit} {r.number}{floorTag(r.floor)} ({trType(r.type)} | {r.beds})
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="flex justify-between gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="btn-grad-secondary px-5 min-h-[42px] text-xs">
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={busy || available.length === 0 || occupied.length === 0}
              onClick={handleConfirm}
              className="btn-grad-primary px-5 min-h-[42px] text-xs disabled:opacity-50"
            >
              {t.trGuestConfirmBtn}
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
  initialSrcRow?: number;
  onClose: () => void;
  onCaptureUndo: (payload: UndoSnapshotPayload, label: string) => void;
  onStateUpdated: (next: AppStateResponse) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}> = ({ open, rooms, initialSrcRow, onClose, onCaptureUndo, onStateUpdated, showAlert }) => {
  const { lang, t, tf, trStatus, trType, trError } = useI18n();
  const floorTag = (floor?: string) => {
    const f = normalizeFloorValue(floor);
    if (!f) return '';
    return ` [${formatFloorLabel(f, {
      ground: t.adminFloorGround,
      mezzanine: t.adminFloorMezzanine,
      floorPrefix: t.adminFloorPrefix,
      unassigned: t.adminFloorUnassigned,
    })}]`;
  };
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
      const matchedSrc =
        initialSrcRow && reserved.some((r) => r.rowIndex === initialSrcRow)
          ? initialSrcRow
          : reserved[0]?.rowIndex || 0;
      const preferredDst =
        targets.find((r) => String(r.status || 'متاحة').trim() === 'متاحة') || targets[0];
      setSrcRow(matchedSrc);
      setDstRow(preferredDst?.rowIndex || 0);
      setShowConflictConfirm(false);
    }
  }, [open, rooms, initialSrcRow]);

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
        tf('trResUndoLabel', { src: selectedSrc.number, dst: selectedDst.number })
      );
      const next = await api.transferRoomReservation(selectedSrc.rowIndex, selectedDst.rowIndex);
      SoundFX.playOperation();
      onStateUpdated(next);
      onClose();
      showAlert(t.rmMovedTitle, tf('trResSuccessMsg', { dst: selectedDst.number }), 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = () => {
    if (!srcRow || !dstRow || srcRow === dstRow) {
      return showAlert(t.notice, t.trResSelectDiff, 'warn');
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
              <span>{t.trResModalHeader}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] min-w-[34px] rounded-lg bg-black/15 flex items-center justify-center cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-5 space-y-4 text-sm">
            <div>
              <label className="block text-xs font-bold mb-1">{t.trResReservedRoomLabel}</label>
              <select
                value={srcRow}
                onChange={(e) => setSrcRow(Number(e.target.value))}
                className="hotel-select w-full px-3.5 py-2.5"
              >
                {reserved.map((r) => (
                  <option key={r.rowIndex} value={r.rowIndex}>
                    {t.publicRoomUnit} {r.number}{floorTag(r.floor)} — {r.bookingCustomer || '-'}
                  </option>
                ))}
              </select>
            </div>
            {selectedSrc && (
              <div className="hotel-subtle-box p-3 text-xs space-y-1">
                <div>
                  <strong>{t.rmCustomerNameLabel}:</strong> {selectedSrc.bookingCustomer || '-'}
                </div>
                <div>
                  <strong>{t.rmMobileLabel}:</strong> {selectedSrc.bookingPhone || '-'}
                </div>
                <div>
                  <strong>{t.trGuestPeriodLabel}</strong>{' '}
                  {formatDateWithWeekday(selectedSrc.bookingFrom, lang) || '-'}{' '}
                  {t.printToWord} {formatDateWithWeekday(selectedSrc.bookingTo, lang) || '-'}
                </div>
                <div>
                  <strong>{t.rmDepositLabel}:</strong>{' '}
                  {parseNumericValue(selectedSrc.bookingDeposit).toLocaleString()} {t.currencyDinar}
                </div>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold mb-1">{t.trResTargetRoomLabel}</label>
              <select
                value={dstRow}
                onChange={(e) => setDstRow(Number(e.target.value))}
                className="hotel-select w-full px-3.5 py-2.5"
              >
                {targets.length === 0 ? (
                  <option value={0}>{t.trResNoTargetOpt}</option>
                ) : (
                  targets.map((r) => (
                    <option key={r.rowIndex} value={r.rowIndex}>
                      {t.publicRoomUnit} {r.number}{floorTag(r.floor)} ({trType(r.type)} |{' '}
                      {trStatus(r.status || 'متاحة')}
                      {r.status === 'مشغولة'
                        ? ` — ${r.guestName || t.trResOccupiedGuestFallback}`
                        : ''}
                      )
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
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={busy || targets.length === 0 || reserved.length === 0}
                onClick={handleConfirm}
                className="btn-grad-warning px-5 min-h-[42px] text-xs disabled:opacity-50"
              >
                {t.trResConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      </div>

      {showConflictConfirm && selectedDst && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl">
            <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
            <h4 className="font-extrabold text-base">{t.trResConflictTitle}</h4>
            <p className="text-xs text-[var(--theme-text-muted)] leading-relaxed">
              {tf('trResConflictMsg', {
                room: selectedDst.number,
                guest: selectedDst.guestName || t.trResOccupiedGuestFallback,
              })}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={executeTransfer}
                className="btn-grad-warning min-h-[42px] text-xs"
              >
                {t.trResConflictSkipBtn}
              </button>
              <button
                type="button"
                onClick={() => setShowConflictConfirm(false)}
                className="btn-grad-secondary min-h-[42px] text-xs"
              >
                {t.undo}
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
  const { t, tf, trError } = useI18n();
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
    // Canonical Arabic audit stamp stored in Firebase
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
        tf('grpCheckoutUndoLabel', { company: selected })
      );
      const next = await api.checkoutCompanyGroupRooms(selected, checkoutStamp);
      SoundFX.playOperation();
      onStateUpdated(next);
      onClose();
      showAlert(t.rmCheckedOutTitle, tf('grpCheckoutSuccessMsg', { company: selected }), 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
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
            <span>{t.grpCheckoutHeader}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-sm">
          <div>
            <label className="block text-xs font-bold mb-1">{t.grpCheckoutSelectLabel}</label>
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              className="hotel-select w-full px-3.5 py-2.5"
            >
              {companies.length === 0 ? (
                <option value="">{t.grpCheckoutNoGroupsOpt}</option>
              ) : (
                companies.map((c) => (
                  <option key={c} value={c}>
                    {tf('grpCheckoutRoomsCountFmt', {
                      name: c,
                      count: occupiedByCompany[c].length,
                    })}
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="hotel-subtle-box p-3.5 text-xs space-y-1.5">
            <div className="font-bold text-rose-600 dark:text-rose-400">
              {tf('grpCheckoutConfirmMsg', { count: matched.length })}
            </div>
            <div>
              <strong>{t.grpCheckoutRoomsLabel}</strong> {matched.map((r) => r.number).join('، ') || '-'}
            </div>
            {totalAmount > 0 && (
              <div className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {tf('grpCheckoutTotalLabel', { total: totalAmount.toLocaleString() })}
              </div>
            )}
            <div className="text-[11px] text-[var(--theme-text-muted)]">
              {t.grpCheckoutAutoCleanHint}
            </div>
          </div>
          <div className="flex justify-between gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="btn-grad-secondary px-5 min-h-[42px] text-xs"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={busy || matched.length === 0}
              onClick={handleConfirm}
              className="btn-grad-danger px-5 min-h-[42px] text-xs disabled:opacity-50"
            >
              {t.grpCheckoutConfirmBtn}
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
  const { t, lang } = useI18n();
  const [docLang, setDocLang] = useState<AppLanguage>(lang);
  const captureRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) setDocLang(lang);
  }, [open, lang]);

  if (!open) return null;

  const docI18n = getI18nForLang(docLang);

  let available = 0;
  let occupied = 0;
  let reserved = 0;
  let cleaning = 0;
  let maintenance = 0;
  for (const r of rooms) {
    const st = String(r.status || 'متاحة').trim();
    if (st === 'متاحة') available++;
    else if (st === 'مشغولة') occupied++;
    else if (st === 'تحت التنظيف') cleaning++;
    else if (st === 'تحت الصيانة') maintenance++;
    if (r.hasBooking) reserved++;
  }
  const stats = {
    total: rooms.length,
    available,
    occupied,
    reserved,
    cleaning,
    maintenance,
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

    const canonStatus = isMaint
      ? 'تحت الصيانة'
      : isClean
        ? 'تحت التنظيف'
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
        ? `${docI18n.t.dashBookingPill} ${r.bookingCustomer}`
        : '';

    return {
      number: r.number,
      type: r.type,
      beds: r.beds,
      status: canonStatus,
      category,
      subtitle,
      guestName: r.guestName,
      bookingCustomer: r.bookingCustomer,
    };
  });

  const renderDocTileBadge = (rm: (typeof mappedRooms)[number]) => {
    if (rm.category === 'maint') return docI18n.t.statusMaintShort;
    if (rm.category === 'clean') return docI18n.t.statusCleanShort;
    return docI18n.trStatus(rm.status);
  };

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
          <div className="flex items-center justify-between px-5 py-4 [background:var(--theme-banner-grad)] text-white">
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <MapIcon className="w-4 h-4 text-amber-400" />
              <span>{docI18n.t.hotelMapHeader}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div dir={docI18n.dir} lang={docLang} className="p-5 overflow-y-auto space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-center">
              <div className="p-2.5 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                <div className="text-[11px] text-[var(--theme-text-muted)] font-bold">
                  {docI18n.t.hotelMapTotalLabel}
                </div>
                <div className="text-xl font-extrabold text-[var(--theme-accent-primary)] tabular-nums">
                  {stats.total}
                </div>
              </div>
              <div className="p-2.5 rounded-xl border border-emerald-500 bg-emerald-50 dark:bg-emerald-950/35">
                <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  {docI18n.t.hotelMapAvailLabel}
                </div>
                <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {stats.available}
                </div>
              </div>
              <div className="p-2.5 rounded-xl border border-rose-500 bg-rose-50 dark:bg-rose-950/35">
                <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  {docI18n.t.hotelMapOccLabel}
                </div>
                <div className="text-xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                  {stats.occupied}
                </div>
              </div>
              <div className="p-2.5 rounded-xl border border-amber-500 bg-amber-50 dark:bg-amber-950/35">
                <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  {docI18n.t.hotelMapResLabel}
                </div>
                <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  {stats.reserved}
                </div>
              </div>
              <div className="p-2.5 rounded-xl border border-sky-500 bg-sky-50 dark:bg-sky-950/35">
                <div className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
                  {docI18n.t.hotelMapCleanLabel}
                </div>
                <div className="text-xl font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                  {stats.cleaning}
                </div>
              </div>
              <div className="p-2.5 rounded-xl border border-[var(--theme-border-accent)] bg-[var(--theme-surface-light)]">
                <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                  {docI18n.t.hotelMapMaintLabel}
                </div>
                <div className="text-xl font-extrabold text-[var(--theme-text-main)] tabular-nums">
                  {stats.maintenance}
                </div>
              </div>
            </div>

            <div>
              <h6 className="font-bold text-sm mb-3">{docI18n.t.hotelMapRoomsGridTitle}</h6>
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
                        <span>{renderDocTileBadge(rm)}</span>
                      </div>
                      <div className="text-[11px] text-[var(--theme-text-muted)]">
                        {docI18n.trType(rm.type)} · {rm.beds}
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
              {t.close}
            </button>
            <DocumentLangSelector value={docLang} onChange={setDocLang} compact />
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
                <span>{t.share}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onPrint({
                    kind: 'hotel_map',
                    lang: docLang,
                    brand,
                    dateStr: new Date().toLocaleDateString(docI18n.dateLocale),
                    stats,
                    rooms: mappedRooms,
                  })
                }
                className="btn-grad-primary px-4 min-h-[40px] text-xs"
              >
                <Printer className="w-4 h-4" />
                <span>{t.print}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Off-screen PNG capture */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
        <div ref={captureRef} dir={docI18n.dir} lang={docLang} className="report-capture-card">
          <UnifiedPrintHeader
            lang={docLang}
            brand={brand}
            title={docI18n.t.hotelMapCaptureTitle}
            subtitle={docI18n.tf('printDateLabel', {
              date: new Date().toLocaleDateString(docI18n.dateLocale),
            })}
            compact
            logoOnly
          />
          <div className="grid grid-cols-6 gap-2 mb-4 text-center text-[11px] font-bold">
            <div className="border border-slate-300 rounded-lg p-2">
              {docI18n.t.printStatsTotal} {stats.total}
            </div>
            <div className="border border-emerald-500 bg-emerald-50 rounded-lg p-2 text-emerald-800">
              {docI18n.t.printStatsAvail} {stats.available}
            </div>
            <div className="border border-rose-500 bg-rose-50 rounded-lg p-2 text-rose-800">
              {docI18n.t.printStatsOcc} {stats.occupied}
            </div>
            <div className="border border-amber-500 bg-amber-50 rounded-lg p-2 text-amber-800">
              {docI18n.t.printStatsRes} {stats.reserved}
            </div>
            <div className="border border-sky-500 bg-sky-50 rounded-lg p-2 text-sky-800">
              {docI18n.t.printStatsClean} {stats.cleaning}
            </div>
            <div className="border border-slate-500 bg-slate-100 rounded-lg p-2 text-slate-800">
              {docI18n.t.printStatsMaint} {stats.maintenance}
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
                    <span>
                      {docI18n.t.publicRoomUnit} {rm.number}
                    </span>
                    <span>{renderDocTileBadge(rm)}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {docI18n.trType(rm.type)} · {rm.beds}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="text-center mt-4 pt-2 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" showSupportPhone />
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
  const { t, tf, lang } = useI18n();
  const [docLang, setDocLang] = useState<AppLanguage>(lang);
  const captureRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) setDocLang(lang);
  }, [open, lang]);

  if (!open || !groupName || groupName === 'ALL') return null;

  const docI18n = getI18nForLang(docLang);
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
  const docDurationLabel =
    uniq.length === 1
      ? `${uniq[0]} ${docI18n.t.daysSuffix}`
      : docI18n.tf('variedDuration', { list: nightsArr.join(' / ') });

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
              <span>{t.grpRepExportTitle}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[32px] min-w-[32px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-6 text-center space-y-4">
            <p className="font-extrabold text-base mb-1">
              {tf('grpRepChooseFormat', { name: groupName })}
            </p>
            <p className="text-xs text-[var(--theme-text-muted)] tabular-nums">
              {tf('grpRepMetaLine', { rooms: mapped.length, guests: totalGuests })}
              {grandTotalAmount > 0
                ? tf('grpRepMetaTotalSuffix', { total: grandTotalAmount.toLocaleString() })
                : ''}
            </p>
            <DocumentLangSelector value={docLang} onChange={setDocLang} compact />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPrint({
                    kind: 'group_report',
                    lang: docLang,
                    brand,
                    groupName,
                    dateStr: new Date().toLocaleDateString(docI18n.dateLocale),
                    rooms: mapped,
                    totalGuests,
                    durationLabel: docDurationLabel,
                    grandTotalAmount,
                  });
                }}
                className="btn-grad-primary min-h-[42px] text-xs"
              >
                <Printer className="w-4 h-4" />
                <span>{t.print}</span>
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
                <span>{t.share}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Off-screen PNG capture */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
        <div ref={captureRef} dir={docI18n.dir} lang={docLang} className="report-capture-card">
          <UnifiedPrintHeader
            lang={docLang}
            brand={brand}
            title={docI18n.tf('printGroupReportTitle', { name: groupName })}
            subtitle={docI18n.tf('printDateLabel', {
              date: new Date().toLocaleDateString(docI18n.dateLocale),
            })}
            compact
          />
          <div className="grid grid-cols-3 gap-2.5">
            {mapped.map((rm) => (
              <div
                key={rm.number}
                className="border border-slate-800 bg-slate-50 rounded-lg p-2.5 text-xs space-y-1.5"
              >
                <div className="font-bold border-b border-slate-300 pb-1">
                  {docI18n.t.publicRoomUnit} {rm.number}
                </div>
                <div>
                  <strong>{docI18n.t.printGuestCol}</strong> {rm.guestName || '-'}
                </div>
                <div className="tabular-nums">
                  <strong>{docI18n.t.printGuestsCol}</strong> {rm.guestsCount}
                </div>
                {(rm.fromDate || rm.toDate) && (
                  <div className="tabular-nums text-[10px] text-slate-700">
                    {formatDateWithWeekday(rm.fromDate, docLang) || '-'} {docI18n.t.printToWord}{' '}
                    {formatDateWithWeekday(rm.toDate, docLang) || '-'}
                  </div>
                )}
                <div className="font-extrabold text-emerald-800 border-t border-slate-300 pt-1 tabular-nums">
                  {docI18n.t.archRoomTotalShort} {rm.roomTotal.toLocaleString()} {docI18n.t.currencyIqd}
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-2.5 mt-4 pt-3 border-t-2 border-slate-900 text-center text-xs font-bold">
            <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
              {docI18n.t.printRoomsCountLine} {mapped.length}
            </div>
            <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
              {docI18n.t.printTotalGuestsLine} {totalGuests}
            </div>
            <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
              {docI18n.t.printDurationLine} {docDurationLabel}
            </div>
            <div className="border border-emerald-700 rounded-lg p-2 bg-emerald-50 text-emerald-900 tabular-nums">
              {docI18n.t.printGrandTotalLine} {grandTotalAmount.toLocaleString()} {docI18n.t.currencyIqd}
            </div>
          </div>
          <div className="text-center mt-4 pt-2 border-t border-slate-300">
            <ProgramIconImg className="program-footer-icon mx-auto" showSupportPhone />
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
  syncRevision?: number;
}> = ({ open, brand, onClose, onPrint, showAlert, syncRevision = 0 }) => {
  const { t, tf, trError, isRtl, lang } = useI18n();
  const [docLang, setDocLang] = useState<AppLanguage>(lang);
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
    setDocLang(lang);
    setLoading(true);
    api
      .getArchivedCompanyGroups()
      .then((res) => setGroups(res.groups || []))
      .catch((err) =>
        showAlert(t.error, err instanceof Error ? trError(err.message) : t.archErrLoadList, 'error')
      )
      .finally(() => setLoading(false));
  }, [open, lang, showAlert, t.error, t.archErrLoadList, trError, syncRevision]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) =>
      `${g.companyName} ${g.fromDate} ${g.toDate} ${g.checkoutDay}`.toLowerCase().includes(q)
    );
  }, [groups, search]);

  if (!open) return null;

  const docI18n = getI18nForLang(docLang);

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
      uniq.length === 1
        ? `${uniq[0]} ${docI18n.t.daysSuffix}`
        : docI18n.tf('variedDuration', { list: nightsArr.join(' / ') });

    return {
      groupName: details.companyName,
      dateStr: details.checkoutDay || new Date().toLocaleDateString(docI18n.dateLocale),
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
          lang: docLang,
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
          try {
            await captureElementToPngAndShare(
              captureRef.current,
              `archive-group-${data.groupName}.png`,
              brand.hotelPhone
            );
          } catch (err) {
            showAlert(
              t.error,
              err instanceof Error ? trError(err.message) : t.archErrLoadDetails,
              'error'
            );
          } finally {
            setBusyKey('');
          }
        }, 90);
        return;
      }
    } catch (err) {
      showAlert(
        t.error,
        err instanceof Error ? trError(err.message) : t.archErrLoadDetails,
        'error'
      );
    }
    setBusyKey('');
  };

  const dirArrow = isRtl ? '←' : '→';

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
              <span>{tf('archModalHeader', { count: groups.length })}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 border-b border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--theme-text-muted)] absolute start-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.archSearchPh}
                className="hotel-input w-full ps-10 pe-4 py-2.5 text-sm"
              />
            </div>
            <DocumentLangSelector value={docLang} onChange={setDocLang} compact />
          </div>

          <div className="p-4 overflow-y-auto space-y-2.5">
            {loading ? (
              <div className="py-10 text-center text-xs text-[var(--theme-text-muted)]">
                {t.archLoadingMsg}
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--theme-text-muted)]">
                {t.archEmptyMsg}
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
                      {t.archPeriodLabel} {g.fromDate || '-'} {dirArrow} {g.toDate || '-'} ·{' '}
                      {t.archCheckoutDayLabel} <strong>{g.checkoutDay || '-'}</strong>
                    </div>
                    <div className="flex flex-wrap gap-3 font-bold tabular-nums pt-0.5">
                      <span>
                        {t.printRoomsCountLine} {g.roomCount}
                      </span>
                      <span>
                        {t.printTotalGuestsLine} {g.totalGuests}
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {t.archGrandTotalShort} {g.totalAmount.toLocaleString()} {t.currencyIqd}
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
                      <span>{t.print}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => handleAction(g, 'share')}
                      className="btn-grad-success min-h-[38px] px-3 text-xs disabled:opacity-50"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{t.share}</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="px-5 py-3 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] flex justify-end">
            <button type="button" onClick={onClose} className="btn-grad-secondary px-5 py-2 text-xs">
              {t.close}
            </button>
          </div>
        </div>
      </div>

      {/* Off-screen PNG capture for Archived Group */}
      {captureData && (
        <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
          <div ref={captureRef} dir={docI18n.dir} lang={docLang} className="report-capture-card">
            <UnifiedPrintHeader
              lang={docLang}
              brand={brand}
              title={docI18n.tf('archCaptureTitle', { name: captureData.groupName })}
              subtitle={docI18n.tf('archCaptureSubtitle', { date: captureData.dateStr })}
              compact
            />
            <div className="grid grid-cols-3 gap-2.5">
              {captureData.rooms.map((rm) => (
                <div
                  key={`${rm.number}-${rm.guestName}`}
                  className="border border-slate-800 bg-slate-50 rounded-lg p-2.5 text-xs space-y-1.5"
                >
                  <div className="font-bold border-b border-slate-300 pb-1">
                    {docI18n.t.publicRoomUnit} {rm.number}
                  </div>
                  <div>
                    <strong>{docI18n.t.printGuestCol}</strong> {rm.guestName || '-'}
                  </div>
                  <div className="tabular-nums">
                    <strong>{docI18n.t.printGuestsCol}</strong> {rm.guestsCount}
                  </div>
                  <div className="font-extrabold text-emerald-800 border-t border-slate-300 pt-1 tabular-nums">
                    {docI18n.t.archRoomTotalShort} {rm.roomTotal.toLocaleString()} {docI18n.t.currencyIqd}
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-2.5 mt-4 pt-3 border-t-2 border-slate-900 text-center text-xs font-bold">
              <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
                {docI18n.t.printRoomsCountLine} {captureData.rooms.length}
              </div>
              <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
                {docI18n.t.printTotalGuestsLine} {captureData.totalGuests}
              </div>
              <div className="border border-slate-800 rounded-lg p-2 bg-slate-100">
                {docI18n.t.printDurationLine} {captureData.durationLabel}
              </div>
              <div className="border border-emerald-700 rounded-lg p-2 bg-emerald-50 text-emerald-900 tabular-nums">
                {docI18n.t.archGrandTotalShort} {captureData.grandTotalAmount.toLocaleString()}{' '}
                {docI18n.t.currencyIqd}
              </div>
            </div>
            <div className="text-center mt-4 pt-2 border-t border-slate-300">
              <ProgramIconImg className="program-footer-icon mx-auto" showSupportPhone />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
