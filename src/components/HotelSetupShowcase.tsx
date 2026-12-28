import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  CloudOff,
  Compass,
  FileText,
  Globe,
  Hotel,
  ListChecks,
  Menu,
  MessageSquareText,
  Search,
  Settings,
  Users,
  UsersRound,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  GUIDE_LOCALES,
  GUIDE_SECTIONS_META,
  GUIDE_SHOT_ASSETS,
  resolveInitialGuideLang,
  type GuideLang,
  type GuideSectionId,
  type GuideShotId,
} from '../lib/guideContent';
import { useI18n } from '../lib/i18n';
import { PROGRAM_ICON_URL } from '../lib/utils';

interface HotelSetupShowcaseProps {
  onComplete: () => void;
  mode?: 'setup' | 'overlay';
}

const GUIDE_LANG_OPTIONS: Array<{ id: GuideLang; label: string }> = [
  { id: 'ar', label: 'العربية' },
  { id: 'ckb', label: 'سۆرانی' },
  { id: 'kmr', label: 'بادینی' },
  { id: 'en', label: 'English' },
];

const SECTION_ICONS: Record<GuideSectionId, React.ComponentType<{ className?: string }>> = {
  setup: Building2,
  rooms: Hotel,
  guests: Users,
  bookings: CalendarClock,
  groups: UsersRound,
  services: MessageSquareText,
  reports: FileText,
  admin: Settings,
  offline: CloudOff,
};

const PROGRESS_WIDTH_CLASSES = [
  'w-[11%]',
  'w-[22%]',
  'w-[33%]',
  'w-[44%]',
  'w-[56%]',
  'w-[67%]',
  'w-[78%]',
  'w-[89%]',
  'w-full',
];

export const HotelSetupShowcase: React.FC<HotelSetupShowcaseProps> = ({
  onComplete,
  mode = 'setup',
}) => {
  const { lang: appLang } = useI18n();
  const [guideLang, setGuideLang] = useState<GuideLang>(() => resolveInitialGuideLang(appLang));
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedShots, setSelectedShots] = useState<Record<string, GuideShotId>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [mobileIndexOpen, setMobileIndexOpen] = useState(false);
  const [zoomShotId, setZoomShotId] = useState<GuideShotId | null>(null);
  const touchStartX = useRef<number | null>(null);

  const bundle = GUIDE_LOCALES[guideLang];
  const isRtl = bundle.dir === 'rtl';
  const isKurdish = guideLang === 'ckb' || guideLang === 'kmr';
  const isOverlay = mode === 'overlay';
  const total = GUIDE_SECTIONS_META.length;
  const activeMeta = GUIDE_SECTIONS_META[activeIndex];
  const activeText = bundle.sections[activeMeta.id];
  const ActiveIcon = SECTION_ICONS[activeMeta.id];
  const isLast = activeIndex === total - 1;

  const activeShotId: GuideShotId =
    selectedShots[activeMeta.id] && activeMeta.shots.includes(selectedShots[activeMeta.id])
      ? selectedShots[activeMeta.id]
      : activeMeta.shots[0];
  const activeShot = GUIDE_SHOT_ASSETS[activeShotId];

  const normalizedQuery = searchTerm.trim().toLowerCase();
  const filteredSections = useMemo(() => {
    if (!normalizedQuery) return GUIDE_SECTIONS_META;
    return GUIDE_SECTIONS_META.filter((meta) => {
      const s = bundle.sections[meta.id];
      const hay = [
        meta.chapter,
        s.title,
        s.shortTitle,
        s.purpose,
        s.howToUse,
        ...s.steps,
        ...(s.notes || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [bundle, normalizedQuery]);

  const goToIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(total - 1, idx));
      setActiveIndex(clamped);
      setMobileIndexOpen(false);
    },
    [total]
  );

  const handleNext = useCallback(() => {
    if (activeIndex < total - 1) goToIndex(activeIndex + 1);
  }, [activeIndex, goToIndex, total]);

  const handlePrev = useCallback(() => {
    if (activeIndex > 0) goToIndex(activeIndex - 1);
  }, [activeIndex, goToIndex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === 'Escape') {
        if (zoomShotId) {
          setZoomShotId(null);
        } else if (isOverlay) {
          onComplete();
        }
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || zoomShotId) return;
      if (e.key === 'ArrowRight') {
        if (isRtl) handlePrev();
        else handleNext();
      } else if (e.key === 'ArrowLeft') {
        if (isRtl) handleNext();
        else handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, isOverlay, isRtl, onComplete, zoomShotId]);

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || zoomShotId) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 56) return;
    if (isRtl) {
      if (delta > 0) handleNext();
      else handlePrev();
    } else {
      if (delta < 0) handleNext();
      else handlePrev();
    }
  };

  const kurdishFontClass = isKurdish ? "font-['Segoe_UI',sans-serif]" : '';

  const renderSectionList = () => (
    <div className="space-y-2.5">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[var(--theme-text-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder={bundle.searchPlaceholder}
          className="hotel-input w-full ps-8 pe-8 py-2 text-xs"
          aria-label={bundle.searchPlaceholder}
        />
        {searchTerm && (
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            aria-label={bundle.clearSearch}
            className="absolute top-1/2 -translate-y-1/2 end-2 text-[var(--theme-text-muted)] hover:text-[var(--theme-text-main)] cursor-pointer p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <nav className="space-y-1" aria-label={bundle.indexTitle}>
        {filteredSections.length === 0 ? (
          <div className="text-xs text-[var(--theme-text-muted)] font-semibold py-4 text-center">
            {bundle.noSearchResults}
          </div>
        ) : (
          filteredSections.map((meta) => {
            const realIndex = GUIDE_SECTIONS_META.findIndex((m) => m.id === meta.id);
            const Icon = SECTION_ICONS[meta.id];
            const isActive = realIndex === activeIndex;
            return (
              <button
                key={meta.id}
                type="button"
                onClick={() => goToIndex(realIndex)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-start text-xs font-extrabold transition cursor-pointer ${
                  isActive
                    ? 'bg-[var(--theme-accent-primary)] text-white shadow-xs'
                    : 'text-[var(--theme-text-main)] hover:bg-[var(--app-surface)] border border-transparent hover:border-[var(--theme-border-soft)]'
                }`}
              >
                <span
                  className={`font-mono-nums text-[11px] shrink-0 ${
                    isActive ? 'text-white/90' : 'text-[var(--theme-accent-primary)]'
                  }`}
                >
                  {meta.chapter}
                </span>
                <Icon className="w-4 h-4 shrink-0 opacity-90" />
                <span className="truncate">{bundle.sections[meta.id].shortTitle}</span>
              </button>
            );
          })
        )}
      </nav>
    </div>
  );

  return (
    <div
      lang={guideLang}
      dir={bundle.dir}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      className={`w-full max-w-6xl mx-auto px-2.5 sm:px-5 ${kurdishFontClass}`}
    >
      <div className="rounded-3xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)] text-[var(--theme-text-main)] shadow-2xl overflow-hidden">
        {/* Header */}
        <header className="px-4 sm:px-6 py-3.5 border-b border-[var(--theme-border-soft)] bg-[var(--app-surface)] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={PROGRAM_ICON_URL}
              alt="RTM"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-extrabold text-[var(--theme-heading)] truncate leading-tight">
                {bundle.headerTitle}
              </div>
              <div className="text-[11px] font-semibold text-[var(--theme-text-muted)] truncate">
                {bundle.headerSubtitle}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 ms-auto flex-wrap justify-end">
            <button
              type="button"
              onClick={() => setMobileIndexOpen((v) => !v)}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-xs font-extrabold text-[var(--theme-text-main)] cursor-pointer"
            >
              <Menu className="w-3.5 h-3.5" />
              <span>{bundle.sectionsToggle}</span>
            </button>

            <div
              className="inline-flex items-center rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] p-0.5 gap-0.5"
              role="group"
              aria-label="Guide Language"
            >
              <Globe className="w-3.5 h-3.5 text-[var(--theme-text-muted)] mx-1.5 hidden sm:block shrink-0" />
              {GUIDE_LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  lang={opt.id}
                  onClick={() => setGuideLang(opt.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap ${
                    opt.id === 'ckb' || opt.id === 'kmr' ? "font-['Segoe_UI',sans-serif]" : ''
                  } ${
                    guideLang === opt.id
                      ? 'bg-[var(--theme-accent-primary)] text-white shadow-xs'
                      : 'text-[var(--theme-text-muted)] hover:text-[var(--theme-text-main)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onComplete}
              aria-label={isOverlay ? bundle.close : bundle.skip}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--theme-border-soft)] hover:border-[var(--theme-border-accent)] text-xs font-extrabold text-[var(--theme-text-muted)] hover:text-[var(--theme-text-main)] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              {isOverlay && <X className="w-3.5 h-3.5" />}
              <span>{isOverlay ? bundle.close : bundle.skip}</span>
            </button>
          </div>
        </header>

        {/* Progress Bar */}
        <div className="h-1 w-full bg-[var(--theme-surface-light)] overflow-hidden">
          <div
            className={`h-full [background:var(--theme-btn-primary-grad)] transition-[width] duration-300 ${
              PROGRESS_WIDTH_CLASSES[activeIndex] || 'w-full'
            }`}
          />
        </div>

        {/* Mobile Collapsible Section Index */}
        {mobileIndexOpen && (
          <div className="lg:hidden p-4 border-b border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--theme-accent-primary)] mb-2.5">
              <BookOpen className="w-4 h-4" />
              <span>{bundle.indexTitle}</span>
            </div>
            {renderSectionList()}
          </div>
        )}

        {/* Main Body: Index Rail + Content Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Desktop Section Index */}
          <aside className="hidden lg:block lg:col-span-3 p-4 border-e border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]/75">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--theme-accent-primary)] mb-3">
              <BookOpen className="w-4 h-4" />
              <span>{bundle.indexTitle}</span>
            </div>
            {renderSectionList()}
          </aside>

          {/* Active Guide Topic */}
          <section className="lg:col-span-9 p-4 sm:p-6 lg:p-7 space-y-5 min-w-0">
            {/* Title & Position */}
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[var(--theme-accent-primary)]/12 text-[var(--theme-accent-primary)] flex items-center justify-center shrink-0">
                  <ActiveIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold text-[var(--theme-accent-primary)] tabular-nums">
                    <span dir="ltr" className="inline-block">
                      {activeMeta.chapter} / {String(total).padStart(2, '0')}
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--theme-heading)] leading-tight mb-0">
                    {activeText.title}
                  </h2>
                </div>
              </div>
              <span className="text-xs font-bold text-[var(--theme-text-muted)] tabular-nums whitespace-nowrap">
                {activeIndex + 1} {bundle.ofLabel} {total}
              </span>
            </div>

            {/* Real Screenshot Viewer */}
            <div className="rounded-2xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] p-3 sm:p-4 space-y-3">
              {activeMeta.shots.length > 1 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {activeMeta.shots.map((shotId) => {
                    const shot = GUIDE_SHOT_ASSETS[shotId];
                    const selected = shotId === activeShotId;
                    return (
                      <button
                        key={shotId}
                        type="button"
                        onClick={() =>
                          setSelectedShots((prev) => ({ ...prev, [activeMeta.id]: shotId }))
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap ${
                          selected
                            ? 'bg-[var(--theme-accent-primary)] text-white shadow-xs'
                            : 'bg-[var(--app-surface)] border border-[var(--theme-border-soft)] text-[var(--theme-text-muted)] hover:text-[var(--theme-text-main)]'
                        }`}
                      >
                        {shot.labels[guideLang]}
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setZoomShotId(activeShotId)}
                className="group relative block w-full overflow-hidden rounded-xl border border-[var(--theme-border-soft)] bg-slate-900/5 cursor-zoom-in text-start"
                aria-label={bundle.zoomHint}
              >
                <div
                  className={
                    activeShot.device === 'mobile'
                      ? 'flex justify-center py-2 bg-slate-900/5'
                      : 'w-full'
                  }
                >
                  <img
                    src={activeShot.src}
                    alt={activeShot.labels[guideLang]}
                    className={
                      activeShot.device === 'mobile'
                        ? 'max-h-[420px] w-auto rounded-xl shadow-md border border-slate-300/60 object-contain'
                        : 'w-full max-h-[430px] object-contain bg-white'
                    }
                  />
                </div>
                <div className="absolute bottom-2 end-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[11px] font-bold opacity-90 group-hover:opacity-100 transition">
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span>{bundle.zoomHint}</span>
                </div>
              </button>

              <div className="text-xs font-bold text-[var(--theme-text-muted)] text-center">
                {activeShot.labels[guideLang]}
              </div>
            </div>

            {/* Q1: Purpose & Q2: How to Use */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-2xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]/70 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--theme-accent-primary)]">
                  <Compass className="w-4 h-4 shrink-0" />
                  <span>{bundle.purposeLabel}</span>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-[var(--theme-text-main)] leading-relaxed mb-0">
                  {activeText.purpose}
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]/70 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--theme-accent-primary)]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{bundle.howToUseLabel}</span>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-[var(--theme-text-main)] leading-relaxed mb-0">
                  {activeText.howToUse}
                </p>
              </div>
            </div>

            {/* Q3: Ordered Steps */}
            <div className="rounded-2xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)] p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[var(--theme-heading)]">
                <ListChecks className="w-4 h-4 text-[var(--theme-accent-primary)] shrink-0" />
                <span>{bundle.stepsLabel}</span>
              </div>
              <ol className="space-y-2.5 m-0 p-0 list-none">
                {activeText.steps.map((stepText, idx) => (
                  <li
                    key={stepText}
                    className="flex items-start gap-2.5 text-xs sm:text-sm font-semibold text-[var(--theme-text-main)] leading-relaxed"
                  >
                    <span className="w-6 h-6 rounded-lg bg-[var(--theme-accent-primary)] text-white font-mono-nums text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="pt-0.5">{stepText}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Important Notes */}
            {activeText.notes && activeText.notes.length > 0 && (
              <div className="rounded-2xl border border-amber-400/45 bg-amber-500/8 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-amber-700 dark:text-amber-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{bundle.notesLabel}</span>
                </div>
                <ul className="space-y-1.5 m-0 p-0 list-disc list-inside text-xs font-semibold text-[var(--theme-text-main)] leading-relaxed">
                  {activeText.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>

        {/* Footer Navigation */}
        <footer className="px-4 sm:px-6 py-3.5 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1 flex-wrap" role="tablist" aria-label={bundle.indexTitle}>
            {GUIDE_SECTIONS_META.map((sec, idx) => (
              <button
                key={sec.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={`${sec.chapter}. ${bundle.sections[sec.id].shortTitle}`}
                onClick={() => goToIndex(idx)}
                className={`h-8 min-w-[28px] px-1.5 rounded-lg text-[11px] font-mono-nums font-extrabold transition cursor-pointer ${
                  idx === activeIndex
                    ? 'bg-[var(--theme-accent-primary)] text-white shadow-xs'
                    : 'text-[var(--theme-text-muted)] hover:bg-[var(--app-surface)] hover:text-[var(--theme-text-main)]'
                }`}
              >
                {sec.chapter}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 ms-auto">
            {activeIndex > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className="px-4 py-2 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)] hover:border-[var(--theme-border-accent)] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
              >
                {isRtl ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                <span>{bundle.prev}</span>
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={onComplete}
                className="btn-grad-primary px-5 py-2.5 text-xs sm:text-sm font-extrabold whitespace-nowrap"
              >
                <span>{isOverlay ? bundle.backToApp : bundle.startSetup}</span>
                {isRtl ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNext}
                className="btn-grad-primary px-5 py-2.5 text-xs sm:text-sm font-extrabold whitespace-nowrap"
              >
                <span>{bundle.next}</span>
                {isRtl ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              </button>
            )}
          </div>
        </footer>
      </div>

      {/* Screenshot Lightbox */}
      {zoomShotId && (
        <div
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-xs p-3 sm:p-6 flex items-center justify-center"
          onClick={() => setZoomShotId(null)}
        >
          <div
            className="max-w-5xl w-full max-h-[92vh] bg-[var(--app-surface)] rounded-2xl border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 border-b border-[var(--theme-border-soft)] flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-[var(--theme-heading)] truncate">
                {GUIDE_SHOT_ASSETS[zoomShotId].labels[guideLang]}
              </span>
              <button
                type="button"
                onClick={() => setZoomShotId(null)}
                aria-label={bundle.closeZoom}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--theme-border-soft)] text-xs font-extrabold cursor-pointer hover:bg-[var(--theme-surface-light)]"
              >
                <X className="w-3.5 h-3.5" />
                <span>{bundle.closeZoom}</span>
              </button>
            </div>
            <div className="p-3 overflow-auto flex items-center justify-center bg-slate-900/5">
              <img
                src={GUIDE_SHOT_ASSETS[zoomShotId].src}
                alt={GUIDE_SHOT_ASSETS[zoomShotId].labels[guideLang]}
                className="max-w-full max-h-[80vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
