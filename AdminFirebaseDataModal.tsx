import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  BedDouble,
  Database,
  FileSpreadsheet,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AdminFirebaseDataResponse, AuditLogCategory } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

type DataTab = 'logs' | 'archive' | 'rooms';

const CATEGORY_LABELS: Record<'ALL' | AuditLogCategory, string> = {
  ALL: 'كل العمليات',
  room: 'الغرف والتسكين',
  booking: 'الحجوزات المسبقة',
  checkout: 'الإخلاء والمحاسبة',
  staff: 'الموظفون',
  settings: 'الإعدادات',
  system: 'النظام',
};

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const AdminFirebaseDataModal: React.FC<Props> = ({ open, onClose, showAlert }) => {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<AdminFirebaseDataResponse | null>(null);
  const [activeTab, setActiveTab] = useState<DataTab>('logs');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | AuditLogCategory>('ALL');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminFirebaseData();
      setData(res);
    } catch (err) {
      showAlert(
        'تعذر جلب البيانات',
        err instanceof Error ? err.message : 'تعذر قراءة البيانات من Firebase.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [showAlert]);

  useEffect(() => {
    if (open) {
      loadData();
    }
  }, [open, loadData]);

  const filteredLogs = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.auditLogs.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (!q) return true;
      const hay =
        `${item.action} ${item.actorName} ${item.target} ${item.details} ${item.timestampDisplay}`.toLowerCase();
      return hay.includes(q);
    });
  }, [data, searchQuery, categoryFilter]);

  const filteredArchive = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.archive;
    return data.archive.filter((a) => {
      const hay =
        `${a.roomNumber} ${a.guestName} ${a.companyName} ${a.phone} ${a.checkedOutBy} ${a.lastModifiedBy} ${a.paymentMethod || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [data, searchQuery]);

  const filteredRooms = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.rooms;
    return data.rooms.filter((r) => {
      const hay =
        `${r.number} ${r.type} ${r.status} ${r.guestName} ${r.companyName} ${r.lastModifiedBy} ${r.bookingCustomer} ${r.bookingBy}`.toLowerCase();
      return hay.includes(q);
    });
  }, [data, searchQuery]);

  const handleExportCsv = () => {
    if (!data) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    let headers: string[] = [];
    let rows: string[][] = [];
    let fileSuffix = activeTab;

    if (activeTab === 'logs') {
      headers = ['التاريخ والوقت', 'العملية', 'التصنيف', 'المنفذ', 'الدور', 'الهدف', 'التفاصيل'];
      rows = filteredLogs.map((l) => [
        l.timestampDisplay,
        l.action,
        CATEGORY_LABELS[l.category] || l.category,
        l.actorName,
        l.actorRole,
        l.target,
        l.details,
      ]);
    } else if (activeTab === 'archive') {
      headers = [
        'الغرفة',
        'النوع',
        'النزيل',
        'الشركة / الكروب',
        'الهاتف',
        'من',
        'إلى',
        'الليالي',
        'الإجمالي',
        'المدفوع',
        'طريقة الدفع',
        'تم الإخلاء بواسطة',
        'سجل التتبع',
      ];
      rows = filteredArchive.map((a) => [
        a.roomNumber,
        a.roomType,
        a.guestName,
        a.companyName,
        a.phone,
        a.fromDate,
        a.toDate,
        String(a.nights),
        String(a.totalAmount ?? ''),
        String(a.paidAmount ?? ''),
        String(a.paymentMethod ?? ''),
        a.checkedOutBy,
        a.lastModifiedBy,
      ]);
    } else {
      headers = [
        'الغرفة',
        'النوع',
        'الأسرة',
        'الحالة',
        'النزيل الحالي',
        'الشركة',
        'سجل التعديلات',
        'الحجز المسبق',
        'منفذ الحجز',
      ];
      rows = filteredRooms.map((r) => [
        r.number,
        String(r.type),
        r.beds,
        String(r.status),
        r.guestName,
        r.companyName,
        r.lastModifiedBy,
        r.hasBooking ? `${r.bookingCustomer} (${r.bookingFrom} - ${r.bookingTo})` : '',
        r.bookingBy,
      ]);
    }

    const csvBody = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\n');
    downloadTextFile(
      `hotel-${fileSuffix}-${dateStamp}.csv`,
      `\uFEFF${csvBody}`,
      'text/csv;charset=utf-8;'
    );
  };

  if (!open) return null;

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
            <Database className="w-5 h-5 shrink-0" />
            <div>
              <h4 className="font-extrabold text-sm sm:text-base mb-0">
                مركز بيانات Firebase وتتبع العمليات
              </h4>
              <p className="text-[11px] text-white/85 mb-0">
                خاص بالمدير فقط — استعراض وتصدير سجلات تتبع العمليات والأرشيف وسجلات الغرف
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Firebase Info & Actions Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {data?.projectId && (
              <span className="font-mono-nums font-bold px-2.5 py-1 rounded-lg bg-[var(--app-surface)] border border-[var(--theme-border-soft)]">
                المشروع: <span dir="ltr">{data.projectId}</span>
              </span>
            )}
            {data?.ownerEmail && (
              <span className="font-mono-nums text-[var(--theme-text-muted)]" dir="ltr">
                {data.ownerEmail}
              </span>
            )}
            {data?.licenseExpiryDate && (
              <span className="font-mono-nums font-bold px-2.5 py-1 rounded-lg bg-[var(--app-surface)] border border-[var(--theme-border-soft)]">
                الصلاحية لغاية: <span dir="ltr">{data.licenseExpiryDate}</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1 font-bold text-[var(--theme-text-muted)]">
              <Users className="w-3.5 h-3.5" />
              <span>الموظفون: {data?.employees.length ?? 0}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={loadData}
              className="btn-grad-info px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              disabled={!data || loading}
              onClick={handleExportCsv}
              className="btn-grad-success px-3 py-1.5 text-xs"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>تصدير CSV</span>
            </button>
          </div>
        </div>

        {/* Tabs & Search */}
        <div className="px-4 sm:px-5 py-3 border-b border-[var(--theme-border-soft)] space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'logs'
                  ? 'btn-grad-primary'
                  : 'hotel-subtle-box text-[var(--theme-text-main)]'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>سجل تتبع العمليات ({data?.auditLogs.length ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('archive')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'archive'
                  ? 'btn-grad-primary'
                  : 'hotel-subtle-box text-[var(--theme-text-main)]'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>أرشيف الإخلاءات ({data?.archive.length ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rooms')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'rooms'
                  ? 'btn-grad-primary'
                  : 'hotel-subtle-box text-[var(--theme-text-main)]'
              }`}
            >
              <BedDouble className="w-3.5 h-3.5" />
              <span>سجلات الغرف ({data?.rooms.length ?? 0})</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className={`relative ${activeTab === 'logs' ? 'sm:col-span-8' : 'sm:col-span-12'}`}>
              <Search className="w-4 h-4 text-[var(--theme-text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالاسم، رقم الغرفة، الموظف، الشركة، أو التفاصيل..."
                className="hotel-input w-full pr-9 pl-3 py-2 text-xs"
              />
            </div>
            {activeTab === 'logs' && (
              <div className="sm:col-span-4">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | AuditLogCategory)}
                  className="hotel-select w-full px-3 py-2 text-xs font-bold"
                >
                  {(Object.keys(CATEGORY_LABELS) as Array<'ALL' | AuditLogCategory>).map((k) => (
                    <option key={k} value={k}>
                      {CATEGORY_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Data Body */}
        <div className="flex-1 overflow-auto p-4 sm:p-5">
          {loading && !data ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-9 h-9 border-4 border-[var(--theme-accent-primary)] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-bold text-[var(--theme-text-muted)]">
                جاري تحميل السجلات من Firebase Firestore...
              </p>
            </div>
          ) : (
            <>
              {/* Tab 1: Operations Tracking */}
              {activeTab === 'logs' && (
                <div className="overflow-x-auto rounded-xl border border-[var(--theme-border-soft)]">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[var(--theme-surface-light)] border-b border-[var(--theme-border-soft)] font-extrabold">
                      <tr>
                        <th className="py-2.5 px-3 whitespace-nowrap">التاريخ والوقت</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">العملية</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">المنفذ</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">الهدف</th>
                        <th className="py-2.5 px-3">التفاصيل</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--theme-border-soft)]">
                      {filteredLogs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-[var(--theme-text-muted)]">
                            لا توجد عمليات مسجلة مطابقة للبحث حالياً.
                          </td>
                        </tr>
                      ) : (
                        filteredLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-[var(--theme-surface-light)]/60">
                            <td className="py-2.5 px-3 font-mono-nums whitespace-nowrap text-[11px] text-[var(--theme-text-muted)]" dir="ltr">
                              {log.timestampDisplay || '-'}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="font-extrabold">{log.action}</span>
                              <span className="block text-[10px] text-[var(--theme-text-muted)]">
                                {CATEGORY_LABELS[log.category] || log.category}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="font-bold">{log.actorName}</span>
                              <span
                                className={`mr-1.5 px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                                  log.actorRole === 'ADMIN'
                                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                    : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                }`}
                              >
                                {log.actorRole === 'ADMIN' ? 'Admin' : 'موظف'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-bold whitespace-nowrap">
                              {log.target || '-'}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] leading-relaxed">
                              {log.details || '-'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab 2: Checkout Archive */}
              {activeTab === 'archive' && (
                <div className="overflow-x-auto rounded-xl border border-[var(--theme-border-soft)]">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[var(--theme-surface-light)] border-b border-[var(--theme-border-soft)] font-extrabold">
                      <tr>
                        <th className="py-2.5 px-3">الغرفة</th>
                        <th className="py-2.5 px-3">النزيل / الشركة</th>
                        <th className="py-2.5 px-3">الفترة</th>
                        <th className="py-2.5 px-3">المبلغ والدفع</th>
                        <th className="py-2.5 px-3">تتبع الإخلاء والتعديل</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--theme-border-soft)]">
                      {filteredArchive.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-[var(--theme-text-muted)]">
                            لا توجد سجلات إخلاء مؤرشفة بعد.
                          </td>
                        </tr>
                      ) : (
                        filteredArchive.map((a) => (
                          <tr key={a.id} className="hover:bg-[var(--theme-surface-light)]/60">
                            <td className="py-2.5 px-3 font-extrabold whitespace-nowrap">
                              غرفة {a.roomNumber}
                              <span className="block text-[10px] font-normal text-[var(--theme-text-muted)]">
                                {a.roomType}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold">{a.guestName || '-'}</div>
                              {a.companyName && (
                                <div className="text-[11px] text-amber-700 dark:text-amber-300 font-bold">
                                  كروب/شركة: {a.companyName}
                                </div>
                              )}
                              {a.phone && (
                                <div className="text-[11px] font-mono-nums text-[var(--theme-text-muted)]" dir="ltr">
                                  {a.phone}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 tabular-nums whitespace-nowrap text-[11px]">
                              <div>{a.fromDate || '-'} ← {a.toDate || '-'}</div>
                              <div className="text-[var(--theme-text-muted)]">{a.nights} ليلة • {a.guestsCount} نزيل</div>
                            </td>
                            <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                              <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
                                {typeof a.totalAmount === 'number'
                                  ? `${a.totalAmount.toLocaleString()} د.ع`
                                  : a.totalDisplay}
                              </div>
                              <div className="text-[11px] text-[var(--theme-text-muted)]">
                                {a.paymentMethod || 'نقدي'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-[11px] space-y-1 max-w-xs">
                              {a.checkedOutBy && (
                                <div className="font-bold">إخلاء: {a.checkedOutBy}</div>
                              )}
                              {a.lastModifiedBy && (
                                <div className="text-[var(--theme-text-muted)]">
                                  التتبع: {a.lastModifiedBy}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab 3: Live Rooms Snapshot */}
              {activeTab === 'rooms' && (
                <div className="overflow-x-auto rounded-xl border border-[var(--theme-border-soft)]">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[var(--theme-surface-light)] border-b border-[var(--theme-border-soft)] font-extrabold">
                      <tr>
                        <th className="py-2.5 px-3">الغرفة</th>
                        <th className="py-2.5 px-3">الحالة</th>
                        <th className="py-2.5 px-3">الإشغال الحالي</th>
                        <th className="py-2.5 px-3">الحجز المسبق</th>
                        <th className="py-2.5 px-3">سجل التتبع على الغرفة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--theme-border-soft)]">
                      {filteredRooms.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-[var(--theme-text-muted)]">
                            لا توجد غرف مطابقة.
                          </td>
                        </tr>
                      ) : (
                        filteredRooms.map((r) => (
                          <tr key={r.id} className="hover:bg-[var(--theme-surface-light)]/60">
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="font-extrabold">غرفة {r.number}</div>
                              <div className="text-[11px] text-[var(--theme-text-muted)]">
                                {r.type} • {r.beds} أسرة
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-bold whitespace-nowrap">
                              {r.status}
                            </td>
                            <td className="py-2.5 px-3 text-[11px]">
                              {r.status === 'مشغولة' ? (
                                <>
                                  <div className="font-bold">{r.guestName || '-'}</div>
                                  {r.companyName && <div>شركة: {r.companyName}</div>}
                                  <div className="text-[var(--theme-text-muted)] tabular-nums">
                                    {r.fromDate || '-'} ← {r.toDate || '-'}
                                  </div>
                                </>
                              ) : (
                                <span className="text-[var(--theme-text-muted)]">-</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[11px]">
                              {r.hasBooking ? (
                                <>
                                  <div className="font-bold">{r.bookingCustomer || '-'}</div>
                                  <div className="text-[var(--theme-text-muted)]">
                                    {r.bookingBy || '-'}
                                  </div>
                                </>
                              ) : (
                                <span className="text-[var(--theme-text-muted)]">-</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] max-w-xs text-[var(--theme-text-muted)]">
                              {r.lastModifiedBy || '-'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
