import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';
import {
  getEffectiveLogoSrc,
  PROGRAM_ICON_URL,
  PROGRAM_SUPPORT_PHONE_DISPLAY,
} from '../lib/utils';
import type { ColorTheme, HotelBrandInfo } from '../types';

export const HotelLogo: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  animated?: boolean;
}> = ({ src, alt, className = 'hotel-logo-img', animated = false }) => {
  const [imgSrc, setImgSrc] = useState<string>(src || PROGRAM_ICON_URL);
  const [failed, setFailed] = useState(false);

  React.useEffect(() => {
    setImgSrc(src || PROGRAM_ICON_URL);
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div className="inline-flex items-center justify-center rounded-2xl bg-slate-900 text-amber-400 p-4 border border-amber-500/30 shadow-sm">
        <Building2 className="w-8 h-8" />
      </div>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (imgSrc !== PROGRAM_ICON_URL) {
          setImgSrc(PROGRAM_ICON_URL);
        } else {
          setFailed(true);
        }
      }}
      className={animated ? `hotel-logo-img ${className}` : `object-contain mx-auto rounded-xl ${className}`}
    />
  );
};

export const ProgramIconImg: React.FC<{
  brand?: Partial<HotelBrandInfo> | null;
  className?: string;
}> = ({ className = 'program-footer-icon' }) => {
  const [src, setSrc] = useState<string>(PROGRAM_ICON_URL);

  return (
    <img
      src={src}
      alt="rTm"
      referrerPolicy="no-referrer"
      onError={() => {
        if ((src as string) !== '/pwa-192x192.png') setSrc('/pwa-192x192.png');
      }}
      className={className}
    />
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      <span>وضع عدم الاتصال — يتم عرض البيانات المخزنة</span>
    </div>
  );
};

export const PWAInstallControl: React.FC<{
  hotelName: string;
  brand?: Partial<HotelBrandInfo> | null;
}> = ({ hotelName, brand }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);

  if (isInstalled) return null;

  const isAndroid = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
  const deviceLabel = isIOS
    ? 'iPhone / iPad'
    : isAndroid
      ? 'أندرويد / Google Play'
      : 'الكمبيوتر / المتصفح';

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="btn install-desktop-btn px-3 py-2 text-xs min-h-[38px] whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4" />
        <span>تثبيت التطبيق</span>
      </button>

      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setShowModal(false)}
        >
          <div
            className="w-full max-w-md rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 bg-[#0f172a] text-white">
              <h5 className="font-bold text-base mb-0">تثبيت التطبيق</h5>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-8 h-8 rounded-lg bg-white/15 border border-white/30 text-white font-extrabold flex items-center justify-center cursor-pointer"
                aria-label="إغلاق"
              >
                ×
              </button>
            </div>
            <div className="p-5 text-center space-y-3 text-sm">
              <div className="flex justify-center">
                <ProgramIconImg
                  brand={brand}
                  className="w-[76px] h-[76px] rounded-[18px] object-cover bg-[#0f172a] border-2 border-[#38bdf8] shadow-[0_6px_16px_rgba(14,165,233,0.28)]"
                />
              </div>
              <h6 className="font-bold text-base text-[var(--theme-accent-primary)] mb-1">
                {hotelName || 'rTm لإدارة الفنادق'}
              </h6>
              <div>
                <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-blue-600 text-white">
                  {deviceLabel}
                </span>
              </div>
              <p className="text-xs text-[var(--theme-text-muted)]">
                ثبّت التطبيق للعمل بملء الشاشة مع دعم التغليف للنشر على Google Play (TWA).
              </p>

              <div className="text-right hotel-subtle-box p-3 text-xs font-semibold leading-relaxed">
                {isIOS ? (
                  <ol className="list-decimal list-inside space-y-1.5">
                    <li>اضغط على زر مشاركة (Share) أسفل متصفح Safari.</li>
                    <li>اختر إضافة إلى الشاشة الرئيسية (Add to Home Screen).</li>
                    <li>اضغط إضافة لتشغيل التطبيق بوضع ملء الشاشة.</li>
                  </ol>
                ) : (
                  <ol className="list-decimal list-inside space-y-1.5">
                    <li>
                      <strong>Android (Chrome):</strong> افتح قائمة المتصفح (⋮) واختر تثبيت التطبيق
                      (Install App).
                    </li>
                    <li>
                      <strong>الكمبيوتر:</strong> اضغط أيقونة التثبيت في شريط العنوان أو القائمة.
                    </li>
                  </ol>
                )}
              </div>

              <div className="flex justify-center gap-2 pt-2 flex-wrap">
                {isInstallable && (
                  <button
                    type="button"
                    onClick={async () => {
                      await install();
                      setShowModal(false);
                    }}
                    className="btn-grad-success px-5 py-2.5 text-xs"
                  >
                    تثبيت الآن
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn-grad-secondary px-5 py-2.5 text-xs"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const ThemeSwitcherButton: React.FC<{
  theme: ColorTheme;
  onChange: (t: ColorTheme) => void;
}> = ({ theme, onChange }) => {
  const [open, setOpen] = useState(false);

  const items: Array<{ key: ColorTheme; label: string; icon: string }> = [
    { key: 'navy', label: 'كلاسك', icon: '🌊' },
    { key: 'warm', label: 'دافئ', icon: '☀️' },
    { key: 'dark', label: 'ليلي', icon: '🌙' },
  ];

  return (
    <>
      <div className="theme-toggle-bar" role="group" aria-label="اختيار مظهر الألوان">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="px-3.5 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer bg-transparent text-[var(--theme-text-main)]"
        >
          <span>🎨</span>
          <span>المظهر</span>
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => setOpen(false)}
        >
          <div className="hotel-theme-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--theme-border-soft)] font-extrabold text-sm">
              <span>🎨 اختيار المظهر</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xl font-extrabold leading-none px-1 cursor-pointer"
                aria-label="إغلاق"
              >
                ×
              </button>
            </div>
            <div className="p-4 flex flex-col gap-2.5">
              {items.map((it) => {
                const active = theme === it.key;
                return (
                  <button
                    key={it.key}
                    type="button"
                    onClick={() => {
                      onChange(it.key);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-sm font-extrabold cursor-pointer transition ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-slate-900 dark:border-slate-400 dark:bg-[#2b2f36] dark:text-white'
                        : 'border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <span>{it.icon}</span>
                      <span>{it.label}</span>
                    </span>
                    <span>{active ? '✓' : ''}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export interface AlertState {
  open: boolean;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'warn' | 'error';
  onClose?: () => void;
}

export const AlertModal: React.FC<{
  alert: AlertState;
  onDismiss: () => void;
}> = ({ alert, onDismiss }) => {
  if (!alert.open) return null;

  const toneConfig = {
    success: {
      icon: <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />,
      titleColor: 'text-emerald-600 dark:text-emerald-400',
    },
    warn: {
      icon: <AlertTriangle className="w-9 h-9 text-amber-500 mx-auto" />,
      titleColor: 'text-amber-600 dark:text-amber-400',
    },
    error: {
      icon: <AlertTriangle className="w-9 h-9 text-rose-500 mx-auto" />,
      titleColor: 'text-rose-600 dark:text-rose-400',
    },
    info: {
      icon: <ShieldCheck className="w-9 h-9 text-[var(--theme-accent-primary)] mx-auto" />,
      titleColor: 'text-[var(--theme-accent-primary)]',
    },
  }[alert.tone];

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      onClick={onDismiss}
    >
      <div
        className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2">{toneConfig.icon}</div>
        <h5 className={`text-base font-extrabold mb-2 ${toneConfig.titleColor}`}>{alert.title}</h5>
        <p className="text-sm text-[var(--theme-text-muted)] mb-5 leading-relaxed">{alert.message}</p>
        <button
          type="button"
          onClick={onDismiss}
          className="btn-grad-primary px-8 py-2.5 text-sm min-h-[42px]"
        >
          موافق
        </button>
      </div>
    </div>
  );
};

export const SystemFooter: React.FC<{
  brand?: Partial<HotelBrandInfo> | null;
}> = ({ brand }) => (
  <footer className="text-center py-4 mt-4 border-t border-[var(--theme-border-soft)] text-[var(--theme-text-muted)] text-xs">
    <div className="mb-1 flex items-center justify-center gap-2">
      <ProgramIconImg
        brand={brand}
        className="program-footer-icon w-[30px] h-[30px]"
      />
    </div>
    <span className="text-[var(--theme-text-muted)] font-mono-nums font-bold">
      {PROGRAM_SUPPORT_PHONE_DISPLAY}
    </span>
  </footer>
);

export { X, getEffectiveLogoSrc };
