import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Globe,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sun,
  Waves,
  X,
} from 'lucide-react';
import { useAppUpdate } from '../hooks/usePWA';
import { OfflineSyncWidget } from './OfflineSyncWidget';
import { selectReleaseNotesForLang } from '../lib/appVersion';
import { LANGUAGE_OPTIONS, useI18n } from '../lib/i18n';
import {
  getEffectiveLogoSrc,
  PROGRAM_ICON_URL,
  PROGRAM_SUPPORT_PHONE_DISPLAY,
} from '../lib/utils';
import type { ColorTheme, HotelBrandInfo } from '../types';

export const GoogleLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <span
    aria-hidden="true"
    className={`inline-flex items-center justify-center rounded-full bg-white p-0.5 shadow-sm shrink-0 ${className}`}
  >
    <svg viewBox="0 0 24 24" className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  </span>
);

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
      decoding="async"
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
  showSupportPhone?: boolean;
}> = ({ className = 'program-footer-icon', showSupportPhone = false }) => {
  const [src, setSrc] = useState<string>(PROGRAM_ICON_URL);

  const img = (
    <img
      src={src}
      alt="RTM"
      referrerPolicy="no-referrer"
      decoding="async"
      onError={() => {
        if ((src as string) !== '/pwa-192x192.png') setSrc('/pwa-192x192.png');
      }}
      className={className}
    />
  );

  if (!showSupportPhone) return img;

  return (
    <div className="inline-flex flex-col items-center gap-0.5">
      {img}
      <span
        dir="ltr"
        className="text-[8px] font-bold font-mono-nums leading-none tracking-tight text-slate-500"
      >
        {PROGRAM_SUPPORT_PHONE_DISPLAY}
      </span>
    </div>
  );
};

export const HotelIconImg: React.FC<{
  brand?: Partial<HotelBrandInfo> | null;
  alt?: string;
  className?: string;
}> = ({
  brand,
  alt,
  className = 'w-10 h-10 rounded-xl object-cover bg-[#0f172a] border border-white/25 shrink-0',
}) => {
  const effectiveSrc = getEffectiveLogoSrc(brand);
  const [src, setSrc] = useState<string>(effectiveSrc);

  React.useEffect(() => {
    setSrc(effectiveSrc);
  }, [effectiveSrc]);

  return (
    <img
      src={src}
      alt={alt || brand?.hotelName || 'RTM'}
      referrerPolicy="no-referrer"
      decoding="async"
      onError={() => {
        setSrc((prev) => {
          const current: string = prev;
          if (current !== PROGRAM_ICON_URL && current !== '/pwa-192x192.png') {
            return PROGRAM_ICON_URL;
          }
          if (current !== '/pwa-192x192.png') {
            return '/pwa-192x192.png';
          }
          return current;
        });
      }}
      className={className}
    />
  );
};

export const OfflineIndicator: React.FC = () => {
  return <OfflineSyncWidget />;
};

const LanguageFlagIcon: React.FC<{ langId: import('../lib/i18n').AppLanguage }> = ({ langId }) => {
  if (langId === 'ar') {
    return (
      <svg
        viewBox="0 0 36 24"
        className="w-7 h-[19px] rounded-[4px] border border-black/15 shadow-xs shrink-0"
        aria-hidden="true"
      >
        <rect width="36" height="8" y="0" fill="#CE1126" />
        <rect width="36" height="8" y="8" fill="#FFFFFF" />
        <rect width="36" height="8" y="16" fill="#111111" />
        <g fill="#007A3D">
          <rect x="11" y="10.2" width="1.4" height="3.6" rx="0.5" />
          <rect x="13.5" y="10.2" width="1.4" height="3.6" rx="0.5" />
          <rect x="16" y="10.2" width="1.4" height="3.6" rx="0.5" />
          <rect x="19" y="10.2" width="1.4" height="3.6" rx="0.5" />
          <rect x="21.5" y="10.2" width="3.5" height="1.3" rx="0.5" />
          <rect x="21.5" y="12.5" width="3.5" height="1.3" rx="0.5" />
        </g>
      </svg>
    );
  }
  if (langId === 'en') {
    return (
      <svg
        viewBox="0 0 36 24"
        className="w-7 h-[19px] rounded-[4px] border border-black/15 shadow-xs shrink-0"
        aria-hidden="true"
      >
        <rect width="36" height="24" fill="#012169" />
        <path d="M0 0L36 24M36 0L0 24" stroke="#FFFFFF" strokeWidth="4.6" />
        <path d="M0 0L36 24M36 0L0 24" stroke="#C8102E" strokeWidth="2.4" />
        <path d="M18 0V24M0 12H36" stroke="#FFFFFF" strokeWidth="7" />
        <path d="M18 0V24M0 12H36" stroke="#C8102E" strokeWidth="4" />
      </svg>
    );
  }
  // Kurdistan Region of Iraq flag for ckb & kmr
  return (
    <svg
      viewBox="0 0 36 24"
      className="w-7 h-[19px] rounded-[4px] border border-black/15 shadow-xs shrink-0"
      aria-hidden="true"
    >
      <rect width="36" height="8" y="0" fill="#ED2024" />
      <rect width="36" height="8" y="8" fill="#FFFFFF" />
      <rect width="36" height="8" y="16" fill="#278E43" />
      <g transform="translate(18 12)" fill="#FEBD11">
        {Array.from({ length: 21 }).map((_, idx) => (
          <polygon
            key={idx}
            points="0,-5.4 0.65,-2.3 -0.65,-2.3"
            transform={`rotate(${(idx * 360) / 21})`}
          />
        ))}
        <circle r="2.55" />
      </g>
    </svg>
  );
};

export const LanguageSwitcherButton: React.FC = () => {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);

  const labelByLang: Record<import('../lib/i18n').AppLanguage, string> = {
    ar: t.langOptionAr,
    en: t.langOptionEn,
    ckb: t.langOptionCkb,
    kmr: t.langOptionKmr,
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rtm-hdr-btn btn bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl text-white w-[32px] h-[32px] min-h-[32px] sm:w-[38px] sm:h-[38px] sm:min-h-[38px] p-0 shrink-0 inline-flex items-center justify-center transition cursor-pointer"
        aria-label={t.languageModalTitle}
        title={t.languageModalTitle}
      >
        <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => setOpen(false)}
        >
          <div className="hotel-theme-modal-box max-w-xs w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--theme-border-soft)] font-extrabold text-sm text-[var(--theme-text-main)]">
              <span className="inline-flex items-center gap-2">
                <Globe className="w-4 h-4 text-[var(--theme-accent-primary)]" />
                <span>{t.languageModalTitle}</span>
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-7 h-7 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer text-[var(--theme-text-main)] transition"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3.5 flex flex-col gap-2">
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = lang === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setLang(opt.id);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-sm font-extrabold cursor-pointer transition text-start ${
                      active
                        ? 'border-[var(--theme-accent-primary)] bg-[var(--app-accent-soft)] text-[var(--theme-text-main)] shadow-xs'
                        : 'border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] hover:border-[var(--theme-border-accent)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3 min-w-0">
                      <LanguageFlagIcon langId={opt.id} />
                      <span className="truncate">{labelByLang[opt.id]}</span>
                    </span>
                    <span className="w-4 flex items-center justify-center text-[var(--theme-accent-primary)] shrink-0">
                      {active ? <Check className="w-4 h-4" /> : null}
                    </span>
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

const DOC_LANG_PRIORITY: Record<string, number> = { ar: 0, kmr: 1, ckb: 2, en: 3 };
const ORDERED_DOCUMENT_LANG_OPTIONS = [...LANGUAGE_OPTIONS].sort(
  (a, b) => (DOC_LANG_PRIORITY[a.id] ?? 9) - (DOC_LANG_PRIORITY[b.id] ?? 9)
);
const BILINGUAL_DOCUMENT_LANG_OPTIONS = ORDERED_DOCUMENT_LANG_OPTIONS.filter(
  (opt) => opt.id === 'ar' || opt.id === 'en'
);

export const DocumentLangSelector: React.FC<{
  value: import('../lib/i18n').AppLanguage;
  onChange: (lang: import('../lib/i18n').AppLanguage) => void;
  compact?: boolean;
  bilingualOnly?: boolean;
}> = ({ value, onChange, compact = false, bilingualOnly = false }) => {
  const { t } = useI18n();
  const options = bilingualOnly ? BILINGUAL_DOCUMENT_LANG_OPTIONS : ORDERED_DOCUMENT_LANG_OPTIONS;
  return (
    <div
      className={`rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface-subtle)] ${
        compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
      } flex flex-wrap items-center justify-between gap-2 text-xs`}
    >
      <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--theme-text-muted)] shrink-0">
        <Globe className="w-3.5 h-3.5 text-[var(--theme-accent-primary)]" />
        <span>{t.docLangLabel}</span>
      </span>
      <div
        className={`grid ${bilingualOnly ? 'grid-cols-2 min-w-[140px]' : 'grid-cols-4 min-w-[200px]'} gap-1 flex-1 sm:flex-initial`}
      >
        {options.map((opt) => {
          const active = value === opt.id;
          const shortTitle =
            opt.id === 'ar'
              ? 'العربية'
              : opt.id === 'en'
                ? 'English'
                : opt.id === 'ckb'
                  ? 'سۆرانی'
                  : 'بادینی';
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition whitespace-nowrap ${
                active
                  ? 'btn-grad-primary text-white shadow-xs'
                  : 'bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] hover:border-[var(--theme-accent-primary)]'
              }`}
            >
              {shortTitle}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const ThemeSwitcherButton: React.FC<{
  theme: ColorTheme;
  onChange: (t: ColorTheme) => void;
  iconOnly?: boolean;
  variant?: 'default' | 'header';
}> = ({ theme, onChange, iconOnly = true, variant = 'default' }) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  const items: Array<{ key: ColorTheme; label: string; icon: React.ReactNode; swatch: string }> = [
    {
      key: 'navy',
      label: t.themeClassicShort,
      icon: <Waves className="w-4 h-4 text-blue-600 dark:text-sky-400" />,
      swatch: 'bg-blue-600',
    },
    {
      key: 'warm',
      label: t.themeWarmShort,
      icon: <Sun className="w-4 h-4 text-amber-500" />,
      swatch: 'bg-amber-500',
    },
    {
      key: 'dark',
      label: t.themeDarkShort,
      icon: <Moon className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
      swatch: 'bg-slate-800',
    },
  ];

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title={t.themeLabel}
          aria-label={t.themeAriaLabel}
          className="rtm-hdr-btn btn bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl text-white w-[32px] h-[32px] min-h-[32px] sm:w-[38px] sm:h-[38px] sm:min-h-[38px] p-0 shrink-0 inline-flex items-center justify-center transition cursor-pointer"
        >
          <Palette className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
      ) : (
        <div className="theme-toggle-bar" role="group" aria-label={t.themeAriaLabel}>
          <button
            type="button"
            onClick={() => setOpen(true)}
            title={t.themeLabel}
            aria-label={t.themeAriaLabel}
            className={
              iconOnly
                ? 'w-9 h-9 p-0 rounded-lg inline-flex items-center justify-center cursor-pointer bg-transparent text-[var(--theme-text-main)]'
                : 'px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer bg-transparent text-[var(--theme-text-main)]'
            }
          >
            <Palette className="w-4 h-4 text-[var(--theme-accent-primary)]" />
            {!iconOnly && <span>{t.themeLabel}</span>}
          </button>
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => setOpen(false)}
        >
          <div className="hotel-theme-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--theme-border-soft)] font-extrabold text-sm">
              <span className="inline-flex items-center gap-2">
                <Palette className="w-4 h-4 text-[var(--theme-accent-primary)]" />
                <span>{t.themeModalTitle}</span>
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-7 h-7 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer transition"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex flex-col gap-2">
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
                        ? 'border-[var(--theme-accent-primary)] bg-[var(--app-accent-soft)] text-[var(--theme-text-main)] shadow-xs'
                        : 'border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] hover:border-[var(--theme-border-accent)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      {it.icon}
                      <span>{it.label}</span>
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-sm ${it.swatch}`} />
                      <span className="w-4 flex items-center justify-center text-[var(--theme-accent-primary)]">
                        {active ? <Check className="w-4 h-4" /> : null}
                      </span>
                    </span>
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
  const { t } = useI18n();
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
          {t.ok}
        </button>
      </div>
    </div>
  );
};

export const SystemFooter: React.FC<{
  brand?: Partial<HotelBrandInfo> | null;
}> = ({ brand }) => {
  return (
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
};

export const AppUpdateNotification: React.FC = () => {
  const { t, lang } = useI18n();
  const {
    showUpdateBanner,
    isUpdating,
    currentVersion,
    newVersion,
    releaseDate,
    detailsUrl,
    remoteInfo,
    applyUpdate,
    dismissUpdate,
  } = useAppUpdate();
  const [showDetails, setShowDetails] = useState(false);

  if (!showUpdateBanner) return null;

  const releaseNotes = selectReleaseNotesForLang(remoteInfo, lang);
  const summaryText = releaseNotes || t.appUpdateMsg;

  return (
    <>
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:end-4 z-[90] max-w-sm rounded-[16px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] shadow-2xl p-4"
      >
        <div className="flex items-start gap-3">
          <RefreshCw
            className={`w-5 h-5 text-[var(--theme-accent-primary)] shrink-0 mt-0.5 ${isUpdating ? 'animate-spin' : ''}`}
          />
          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-sm font-extrabold">{t.appUpdateTitle}</span>
                {newVersion ? (
                  <span className="text-[11px] font-bold font-mono-nums px-2 py-0.5 rounded-md bg-[var(--app-surface-subtle)] border border-[var(--theme-border-soft)] text-[var(--theme-accent-primary)]">
                    {t.appUpdateVersionLabel} v{newVersion}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-[var(--theme-text-muted)] leading-relaxed mt-1 mb-0 line-clamp-2">
                {summaryText}
              </p>
            </div>
            <div className="flex items-center gap-2 pt-0.5 flex-wrap">
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => void applyUpdate()}
                className="btn-grad-primary px-3.5 py-1.5 text-xs min-h-[34px]"
              >
                {t.appUpdateNowBtn}
              </button>
              {detailsUrl ? (
                <a
                  href={detailsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-grad-secondary px-3 py-1.5 text-xs min-h-[34px] inline-flex items-center justify-center no-underline"
                >
                  {t.appUpdateDownloadBtn}
                </a>
              ) : (newVersion || releaseNotes || releaseDate) ? (
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => setShowDetails(true)}
                  className="btn-grad-secondary px-3 py-1.5 text-xs min-h-[34px]"
                >
                  {t.appUpdateDetailsBtn}
                </button>
              ) : null}
              <button
                type="button"
                disabled={isUpdating}
                onClick={dismissUpdate}
                className="px-2.5 py-1.5 text-xs font-bold text-[var(--theme-text-muted)] hover:text-[var(--theme-text-main)] bg-transparent border-0 cursor-pointer min-h-[34px]"
              >
                {t.appUpdateLaterBtn}
              </button>
            </div>
          </div>
        </div>
      </div>

      {showDetails && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => setShowDetails(false)}
        >
          <div
            className="hotel-theme-modal-box max-w-sm w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--theme-border-soft)] font-extrabold text-sm">
              <span>{t.appUpdateDetailsTitle}</span>
              <button
                type="button"
                onClick={() => setShowDetails(false)}
                className="w-7 h-7 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer transition"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div className="hotel-subtle-box p-3 space-y-1.5 font-semibold">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--theme-text-muted)]">{t.appUpdateCurrentLabel}</span>
                  <span className="font-mono-nums font-bold">v{currentVersion}</span>
                </div>
                {newVersion ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--theme-text-muted)]">{t.appUpdateNewLabel}</span>
                    <span className="font-mono-nums font-bold text-[var(--theme-accent-primary)]">
                      v{newVersion}
                    </span>
                  </div>
                ) : null}
                {releaseDate ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--theme-text-muted)]">{t.appUpdateDateLabel}</span>
                    <span className="font-mono-nums font-bold">{releaseDate}</span>
                  </div>
                ) : null}
              </div>
              <p className="text-[var(--theme-text-main)] leading-relaxed mb-0">
                {releaseNotes || t.appUpdateNoNotesMsg}
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => {
                    setShowDetails(false);
                    void applyUpdate();
                  }}
                  className="btn-grad-primary px-4 py-2 text-xs min-h-[36px]"
                >
                  {t.appUpdateNowBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDetails(false)}
                  className="btn-grad-secondary px-4 py-2 text-xs min-h-[36px]"
                >
                  {t.close}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export { X, getEffectiveLogoSrc };
