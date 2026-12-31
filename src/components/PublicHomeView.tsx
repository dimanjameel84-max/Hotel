import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  BedDouble,
  BellRing,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Headset,
  Images,
  Layers,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Shield,
} from 'lucide-react';
import { useI18n } from '../lib/i18n';
import {
  buildWhatsappDirectUrl,
  buildWhatsappInquiryUrl,
  collectHotelUniquePhones,
  compareFloors,
  formatFloorLabel,
  getEffectiveLogoSrc,
  isSafeHttpUrl,
  normalizeFloorValue,
} from '../lib/utils';
import type { PublicRoomData, PublicStateResponse } from '../types';
import { HotelLogo } from './ShellComponents';

const GuestServicePortal = lazy(() =>
  import('./GuestServicePortal').then((m) => ({ default: m.GuestServicePortal }))
);

interface Props {
  publicState: PublicStateResponse;
  onGoToLogin: () => void;
}

export const PublicHomeView: React.FC<Props> = ({ publicState, onGoToLogin }) => {
  const { t, tf, trStatus, trType, isRtl } = useI18n();
  const [imgIndex, setImgIndex] = useState(0);
  const [txtIndex, setTxtIndex] = useState(0);
  const [showRoomsModal, setShowRoomsModal] = useState(false);
  const [showGuestService, setShowGuestService] = useState(false);
  const [galleryRoom, setGalleryRoom] = useState<PublicRoomData | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [zoomScale, setZoomScale] = useState(1);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });
  const [secretLoginRevealed, setSecretLoginRevealed] = useState(false);
  const [floorFilter, setFloorFilter] = useState('ALL');

  const logoTapRef = useRef({ count: 0, lastAt: 0 });
  const zoomStageRef = useRef<HTMLDivElement | null>(null);
  const zoomImgRef = useRef<HTMLImageElement | null>(null);
  const gestureRef = useRef({
    startDistance: 0,
    startScale: 1,
    lastX: 0,
    lastY: 0,
    swipeStartX: 0,
    swipeStartY: 0,
    lastTap: 0,
    dragging: false,
  });

  const images = publicState.carouselImages || [];
  const texts = publicState.carouselTexts || [];
  const availableRooms = useMemo(
    () => (publicState.rooms || []).filter((r) => r.status === 'متاحة'),
    [publicState.rooms]
  );
  const floorLabels = useMemo(
    () => ({
      ground: t.adminFloorGround,
      mezzanine: t.adminFloorMezzanine,
      floorPrefix: t.adminFloorPrefix,
      unassigned: t.adminFloorUnassigned,
    }),
    [t.adminFloorGround, t.adminFloorMezzanine, t.adminFloorPrefix, t.adminFloorUnassigned]
  );
  const { publicFloorTabs, hasPublicFloors } = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();
    let anyFloor = false;
    for (const r of availableRooms) {
      const f = normalizeFloorValue(r.floor);
      if (f) anyFloor = true;
      const key = f || '__UNASSIGNED__';
      const prev = map.get(key);
      if (prev) prev.count++;
      else {
        map.set(key, {
          key,
          label: f ? formatFloorLabel(f, floorLabels) : floorLabels.unassigned,
          count: 1,
        });
      }
    }
    const list = Array.from(map.values()).sort((a, b) =>
      compareFloors(a.key === '__UNASSIGNED__' ? '' : a.key, b.key === '__UNASSIGNED__' ? '' : b.key)
    );
    return { publicFloorTabs: anyFloor ? list : [], hasPublicFloors: anyFloor };
  }, [availableRooms, floorLabels]);
  const visibleAvailableRooms = useMemo(() => {
    if (!hasPublicFloors || floorFilter === 'ALL') return availableRooms;
    return availableRooms.filter(
      (r) => (normalizeFloorValue(r.floor) || '__UNASSIGNED__') === floorFilter
    );
  }, [availableRooms, floorFilter, hasPublicFloors]);
  const phones = useMemo(() => collectHotelUniquePhones(publicState), [publicState]);
  const primaryPhone = publicState.hotelPhone || phones[0] || '';
  const whatsappDirectUrl = useMemo(() => buildWhatsappDirectUrl(primaryPhone), [primaryPhone]);
  const hasWhatsappCall = Boolean(whatsappDirectUrl);
  const hasMap = isSafeHttpUrl(publicState.hotelMapUrl || '');
  const hasAddress = Boolean((publicState.hotelAddress || '').trim());
  const hasEmail = Boolean((publicState.hotelEmail || '').trim());
  const logoSrc = useMemo(() => getEffectiveLogoSrc(publicState), [publicState]);
  const carouselPaused = showRoomsModal || showGuestService || Boolean(galleryRoom);

  useEffect(() => {
    if (images.length <= 1 || carouselPaused) return;
    const t = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setImgIndex((i) => (i + 1) % images.length);
    }, 5000);
    return () => clearInterval(t);
  }, [images.length, carouselPaused]);

  useEffect(() => {
    if (texts.length <= 1 || carouselPaused) return;
    const t = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setTxtIndex((i) => (i + 1) % texts.length);
    }, 4500);
    return () => clearInterval(t);
  }, [texts.length, carouselPaused]);

  useEffect(() => {
    setSecretLoginRevealed(false);
    logoTapRef.current = { count: 0, lastAt: 0 };
  }, [publicState.hideLoginButton]);

  useEffect(() => {
    if (publicState.hideServicesButton && showGuestService) {
      setShowGuestService(false);
    }
  }, [publicState.hideServicesButton, showGuestService]);

  const fallbackRoomNumbers = useMemo(
    () => (publicState.rooms || []).map((r) => r.number),
    [publicState.rooms]
  );

  const handleHotelIconTap = () => {
    if (!publicState.hideLoginButton || secretLoginRevealed) return;
    const now = Date.now();
    const prev = logoTapRef.current;
    const nextCount = now - prev.lastAt <= 1500 ? prev.count + 1 : 1;
    if (nextCount >= 3) {
      logoTapRef.current = { count: 0, lastAt: 0 };
      setSecretLoginRevealed(true);
    } else {
      logoTapRef.current = { count: nextCount, lastAt: now };
    }
  };

  // Apply zoom/pan transform imperatively to avoid inline JSX styles
  useEffect(() => {
    if (zoomImgRef.current) {
      if (zoomScale <= 1.01) {
        zoomImgRef.current.style.transform = 'translate(0px, 0px) scale(1)';
      } else {
        zoomImgRef.current.style.transform = `translate(${translate.x}px, ${translate.y}px) scale(${zoomScale})`;
      }
    }
  }, [zoomScale, translate, galleryRoom, galleryIndex]);

  const resetGalleryZoom = () => {
    setZoomScale(1);
    setTranslate({ x: 0, y: 0 });
  };

  const adjustGalleryZoom = (delta: number) => {
    setZoomScale((prev) => {
      const next = Math.min(4, Math.max(1, Number((prev + delta).toFixed(2))));
      if (next <= 1.01) {
        setTranslate({ x: 0, y: 0 });
        return 1;
      }
      return next;
    });
  };

  const galleryImages = galleryRoom?.images || [];
  const nextGallerySlide = () => {
    if (galleryImages.length <= 1) return;
    resetGalleryZoom();
    setGalleryIndex((i) => (i + 1) % galleryImages.length);
  };
  const prevGallerySlide = () => {
    if (galleryImages.length <= 1) return;
    resetGalleryZoom();
    setGalleryIndex((i) => (i - 1 + galleryImages.length) % galleryImages.length);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      g.startDistance = Math.hypot(dx, dy);
      g.startScale = zoomScale;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - g.lastTap < 280) {
        if (zoomScale > 1.05) {
          resetGalleryZoom();
        } else {
          setZoomScale(2.2);
          setTranslate({ x: 0, y: 0 });
        }
      }
      g.lastTap = now;
      g.lastX = e.touches[0].clientX;
      g.lastY = e.touches[0].clientY;
      g.swipeStartX = e.touches[0].clientX;
      g.swipeStartY = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (e.touches.length === 2 && g.startDistance > 0) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const next = Math.min(4, Math.max(1, g.startScale * (Math.hypot(dx, dy) / g.startDistance)));
      setZoomScale(next);
      if (next <= 1.01) setTranslate({ x: 0, y: 0 });
    } else if (e.touches.length === 1 && zoomScale > 1.05) {
      const dx = e.touches[0].clientX - g.lastX;
      const dy = e.touches[0].clientY - g.lastY;
      g.lastX = e.touches[0].clientX;
      g.lastY = e.touches[0].clientY;
      setTranslate((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (zoomScale <= 1.05 && e.changedTouches.length === 1) {
      const dx = e.changedTouches[0].clientX - g.swipeStartX;
      const dy = e.changedTouches[0].clientY - g.swipeStartY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (dx < 0) nextGallerySlide();
        else prevGallerySlide();
      }
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (zoomScale <= 1.05) return;
    e.preventDefault();
    gestureRef.current.dragging = true;
    gestureRef.current.lastX = e.clientX;
    gestureRef.current.lastY = e.clientY;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!gestureRef.current.dragging || zoomScale <= 1.05) return;
    const dx = e.clientX - gestureRef.current.lastX;
    const dy = e.clientY - gestureRef.current.lastY;
    gestureRef.current.lastX = e.clientX;
    gestureRef.current.lastY = e.clientY;
    setTranslate((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
  };

  const handleMouseUp = () => {
    gestureRef.current.dragging = false;
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-4 pt-4">
      <div className="main-public-showcase text-center">
        {/* C1 Hotel Logo + Welcome Line */}
        <div className="mb-2">
          <div className="hotel-logo-frame" onClick={handleHotelIconTap}>
            <HotelLogo
              src={logoSrc}
              alt={publicState.hotelName || t.publicLogoAlt}
              animated
            />
          </div>
          <p className="font-bold text-[var(--theme-accent-primary)] text-lg mt-2 mb-0">
            {t.publicWelcomeWish}
          </p>
        </div>

        {/* Contact & Location Bar (Exact 2-column CSS grid) */}
        {(hasAddress || phones.length > 0 || hasEmail || hasMap || hasWhatsappCall) && (
          <div className="hotel-public-bar">
            <div className="hotel-public-right">
              {hasAddress && (
                <div className="hotel-address-line">
                  <MapPin className="w-4 h-4 text-[var(--theme-accent-primary)] shrink-0" />
                  <span>{publicState.hotelAddress}</span>
                </div>
              )}
              {phones.length > 0 && (
                <div className="hotel-phones-row">
                  {phones.map((ph) => (
                    <a
                      key={ph}
                      href={`tel:${ph.replace(/\s+/g, '')}`}
                      dir="ltr"
                      className="hotel-contact-chip"
                    >
                      <Phone className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="tabular-nums">{ph}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="hotel-public-left">
              {(hasWhatsappCall || hasMap) && (
                <div className="hotel-map-btn-cell flex items-center justify-center sm:justify-end gap-2">
                  {hasWhatsappCall && (
                    <a
                      href={whatsappDirectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={t.publicWhatsappCallBtn}
                      aria-label={t.publicWhatsappCallBtn}
                      className="btn-grad-success w-10 h-9 p-0 inline-flex items-center justify-center shadow-sm no-underline"
                    >
                      <Headset className="w-4 h-4" />
                    </a>
                  )}
                  {hasMap && (
                    <a
                      href={publicState.hotelMapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={t.publicHotelLocationBtn}
                      aria-label={t.publicHotelLocationBtn}
                      className="btn-grad-primary w-10 h-9 p-0 inline-flex items-center justify-center shadow-sm no-underline"
                    >
                      <MapPin className="w-4 h-4" />
                    </a>
                  )}
                </div>
              )}
              {hasEmail && (
                <a href={`mailto:${publicState.hotelEmail}`} className="hotel-email-line">
                  <Mail className="w-3.5 h-3.5 text-[var(--theme-accent-primary)]" />
                  <span dir="ltr">{publicState.hotelEmail}</span>
                </a>
              )}
            </div>
          </div>
        )}

        <h1 className="font-extrabold text-[var(--theme-heading)] text-2xl sm:text-3xl mb-4 mt-2">
          {publicState.hotelName || t.publicWelcomeDefaultTitle}
        </h1>

        {/* Image Carousel */}
        {images.length > 0 && (
          <div className="relative mb-5 carousel-stage-bg overflow-hidden shadow-md">
            <img
              src={images[imgIndex]}
              alt={tf('publicHotelPhotoAlt', { index: imgIndex + 1 })}
              referrerPolicy="no-referrer"
              decoding="async"
              className="w-full max-h-[420px] object-contain mx-auto rounded-[15px]"
            />
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setImgIndex((imgIndex - 1 + images.length) % images.length)}
                  className="absolute start-3 top-1/2 -translate-y-1/2 min-h-[42px] min-w-[42px] rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
                  aria-label={t.publicPrevSlide}
                >
                  {isRtl ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setImgIndex((imgIndex + 1) % images.length)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 min-h-[42px] min-w-[42px] rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
                  aria-label={t.publicNextSlide}
                >
                  {isRtl ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                </button>
              </>
            )}
          </div>
        )}

        {/* Text Carousel */}
        {texts.length > 0 && (
          <div className="relative mb-5">
            <div className="text-carousel-card shadow-sm">
              <p className="text-base sm:text-lg font-bold text-[var(--theme-text-main)] max-w-2xl">
                {texts[txtIndex]}
              </p>
            </div>
            {texts.length > 1 && (
              <div className="flex justify-center gap-1.5 mt-2">
                {texts.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setTxtIndex(idx)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === txtIndex ? 'w-6 bg-[var(--theme-accent-primary)]' : 'w-2 bg-slate-300'
                    }`}
                    aria-label={tf('publicSlideAria', { index: idx + 1 })}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        <hr className="my-5 border-[var(--theme-border-soft)]" />

        <div className="max-w-xl mx-auto mb-3 space-y-2.5">
          <button
            type="button"
            onClick={() => setShowRoomsModal(true)}
            className="w-full btn-grad-success py-3.5 px-6 text-base sm:text-lg font-extrabold shadow-md"
          >
            <DoorOpen className="w-5 h-5" />
            <span>{t.publicAvailableRoomsAndBook}</span>
          </button>

          {publicState.hotelId && !publicState.hideServicesButton && (
            <button
              type="button"
              onClick={() => setShowGuestService(true)}
              className="w-full btn-grad-primary py-3 px-6 text-sm sm:text-base font-extrabold shadow-sm"
            >
              <BellRing className="w-4 h-4" />
              <span>{t.gsPublicBtn}</span>
            </button>
          )}
        </div>

        {(!publicState.hideLoginButton || secretLoginRevealed) && (
          <div className="text-center mt-3">
            <button
              type="button"
              onClick={onGoToLogin}
              className="btn-grad-secondary px-4 py-2 text-xs font-bold"
            >
              <Shield className="w-4 h-4" />
              <span>{t.publicStaffLoginBtn}</span>
            </button>
          </div>
        )}
      </div>

      {/* #publicVisitorModal */}
      {showRoomsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4"
          onClick={() => setShowRoomsModal(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="btn-grad-success rounded-none flex items-center justify-between px-5 py-4 text-white">
              <h5 className="font-bold text-base mb-0">
                {tf('publicAvailableRoomsModalTitle', { count: availableRooms.length })}
              </h5>
              <button
                type="button"
                onClick={() => setShowRoomsModal(false)}
                className="w-8 h-8 rounded-lg bg-white/15 border border-white/30 text-white font-extrabold flex items-center justify-center cursor-pointer"
                aria-label={t.close}
              >
                ×
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
              <p className="text-xs text-[var(--theme-text-muted)]">{t.publicAvailableRoomsHint}</p>

              {hasPublicFloors && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setFloorFilter('ALL')}
                    className={`shrink-0 px-3 py-1 rounded-lg text-xs font-extrabold border transition cursor-pointer ${
                      floorFilter === 'ALL'
                        ? 'btn-grad-success text-white border border-transparent'
                        : 'bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] border-[var(--theme-border-soft)]'
                    }`}
                  >
                    {t.adminFloorAll} ({availableRooms.length})
                  </button>
                  {publicFloorTabs.map((ft) => {
                    const active = floorFilter === ft.key;
                    return (
                      <button
                        key={ft.key}
                        type="button"
                        onClick={() => setFloorFilter(ft.key)}
                        className={`shrink-0 px-3 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                          active
                            ? 'btn-grad-success text-white border border-transparent'
                            : 'bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] border-[var(--theme-border-soft)]'
                        }`}
                      >
                        {ft.label} ({ft.count})
                      </button>
                    );
                  })}
                </div>
              )}

              {visibleAvailableRooms.length === 0 ? (
                <div className="text-center py-10 text-sm text-[var(--theme-text-muted)]">
                  {t.publicNoRoomsAvailable}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[450px] overflow-y-auto p-0.5">
                  {visibleAvailableRooms.map((room) => {
                    const cleanFloor = normalizeFloorValue(room.floor);
                    return (
                      <div
                        key={room.id}
                        className="card-custom p-4 border-2 border-emerald-500/60 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h5 className="font-extrabold text-base text-emerald-700 dark:text-emerald-400 mb-0">
                            {t.publicRoomUnit} {room.number}
                          </h5>
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-emerald-600 text-white">
                            {trStatus(room.status)}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--theme-text-muted)] mb-0 flex flex-wrap items-center gap-1.5 leading-snug">
                          <span>{trType(room.type)}</span>
                          <span>•</span>
                          <span
                            className="inline-flex items-center gap-1 tabular-nums"
                            title={tf('publicBedsCountLabel', { beds: room.beds })}
                            aria-label={tf('publicBedsCountLabel', { beds: room.beds })}
                          >
                            <BedDouble className="w-3.5 h-3.5 shrink-0" />
                            <span>{room.beds}</span>
                          </span>
                          {cleanFloor && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--theme-surface-light)] border border-[var(--theme-border-soft)] text-[10px] font-bold text-[var(--theme-text-main)] tabular-nums"
                              title={formatFloorLabel(cleanFloor, floorLabels)}
                              aria-label={formatFloorLabel(cleanFloor, floorLabels)}
                            >
                              <Layers className="w-3 h-3 shrink-0 opacity-75" />
                              <span>{cleanFloor}</span>
                            </span>
                          )}
                        </p>
                      <div className="grid gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            resetGalleryZoom();
                            setGalleryIndex(0);
                            setGalleryRoom(room);
                          }}
                          className="btn-grad-primary py-2 text-xs font-bold"
                        >
                          <Images className="w-4 h-4" />
                          <span>{tf('publicPhotosBtn', { count: room.images?.length || 0 })}</span>
                        </button>
                        <a
                          href={buildWhatsappInquiryUrl(primaryPhone, room.number, room.type)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-grad-success py-2 text-xs font-bold no-underline"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>{t.publicBookWhatsappBtn}</span>
                        </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-[var(--theme-border-soft)] flex items-center justify-between flex-wrap gap-2">
              {hasWhatsappCall || hasMap ? (
                <div className="flex items-center gap-2">
                  {hasWhatsappCall && (
                    <a
                      href={whatsappDirectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={t.publicWhatsappCallBtn}
                      aria-label={t.publicWhatsappCallBtn}
                      className="btn-grad-success w-10 h-9 p-0 inline-flex items-center justify-center shadow-sm no-underline"
                    >
                      <Headset className="w-4 h-4" />
                    </a>
                  )}
                  {hasMap && (
                    <a
                      href={publicState.hotelMapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={t.publicHotelLocationBtn}
                      aria-label={t.publicHotelLocationBtn}
                      className="btn-grad-primary w-10 h-9 p-0 inline-flex items-center justify-center shadow-sm no-underline"
                    >
                      <MapPin className="w-4 h-4" />
                    </a>
                  )}
                </div>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setShowRoomsModal(false)}
                className="btn-grad-secondary px-5 py-2 text-xs font-bold"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* #roomGalleryModal (Exact Touch Pinch + Wheel + Mouse Drag + Thumbnails) */}
      {galleryRoom && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-xs p-3 sm:p-4"
          onClick={() => setGalleryRoom(null)}
        >
          <div
            className="w-full max-w-3xl flex flex-col rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 [background:var(--theme-banner-grad)] text-white border-b border-[var(--theme-border-soft)]">
              <div className="flex items-center gap-2">
                <h5 className="font-bold text-base mb-0">
                  {tf('publicRoomPhotosTitle', { room: galleryRoom.number })}
                </h5>
                <span className="px-2.5 py-0.5 rounded-md bg-white/15 text-white text-xs font-bold tabular-nums">
                  {galleryImages.length > 0 ? `${galleryIndex + 1} / ${galleryImages.length}` : '0 / 0'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setGalleryRoom(null)}
                className="w-8 h-8 rounded-lg bg-white/15 border border-white/30 text-white font-extrabold flex items-center justify-center cursor-pointer"
                aria-label={t.close}
              >
                ×
              </button>
            </div>

            <div className="p-4 text-center space-y-3">
              {galleryImages.length > 0 && (
                <div className="flex justify-center items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => adjustGalleryZoom(-0.4)}
                    className="btn-grad-secondary px-3 py-1.5 text-xs font-bold"
                    title={t.publicZoomOut}
                  >
                    -
                  </button>
                  <span className="px-2.5 py-1 rounded bg-[var(--theme-surface-tint)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] text-xs font-bold min-w-[52px] tabular-nums">
                    {Math.round(zoomScale * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustGalleryZoom(0.4)}
                    className="btn-grad-secondary px-3 py-1.5 text-xs font-bold"
                    title={t.publicZoomIn}
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={resetGalleryZoom}
                    className="btn-grad-info px-3 py-1.5 text-xs font-bold"
                  >
                    {t.publicZoomReset}
                  </button>
                </div>
              )}

              {galleryImages.length === 0 ? (
                <p className="text-center text-[var(--theme-text-muted)] py-12 text-sm">{t.publicNoPhotosRoom}</p>
              ) : (
                <>
                  <div
                    ref={zoomStageRef}
                    className={`touch-zoom-stage ${zoomScale > 1.05 ? 'is-zoomed' : ''}`}
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                    onWheel={(e) => {
                      e.preventDefault();
                      adjustGalleryZoom(e.deltaY < 0 ? 0.25 : -0.25);
                    }}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                    onDoubleClick={() => {
                      if (zoomScale > 1.05) resetGalleryZoom();
                      else setZoomScale(2.2);
                    }}
                  >
                    <img
                      ref={zoomImgRef}
                      src={galleryImages[galleryIndex]}
                      alt={`${t.publicRoomUnit} ${galleryRoom.number} - ${galleryIndex + 1}`}
                      referrerPolicy="no-referrer"
                      decoding="async"
                      className="touch-zoom-img"
                    />
                  </div>

                  {galleryImages.length > 1 && (
                    <div className="flex justify-between items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={prevGallerySlide}
                        className="btn-grad-secondary px-4 py-2 text-xs font-bold"
                      >
                        {t.publicPrevSlide}
                      </button>
                      <div className="text-xs text-sky-400">{t.publicGalleryHint}</div>
                      <button
                        type="button"
                        onClick={nextGallerySlide}
                        className="btn-grad-secondary px-4 py-2 text-xs font-bold"
                      >
                        {t.publicNextSlide}
                      </button>
                    </div>
                  )}

                  {galleryImages.length > 1 && (
                    <div className="room-gallery-thumbs">
                      {galleryImages.map((thumbUrl, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            resetGalleryZoom();
                            setGalleryIndex(idx);
                          }}
                          className={`room-gallery-thumb ${idx === galleryIndex ? 'active' : ''}`}
                          aria-label={tf('publicPhotoAria', { index: idx + 1 })}
                        >
                          <img
                            src={thumbUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            decoding="async"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-700 flex justify-center">
              <button
                type="button"
                onClick={() => setGalleryRoom(null)}
                className="btn-grad-secondary px-6 py-2 text-xs font-bold"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {publicState.hotelId && !publicState.hideServicesButton && showGuestService && (
        <Suspense fallback={null}>
          <GuestServicePortal
            open={showGuestService}
            hotelId={publicState.hotelId}
            hotelName={publicState.hotelName || t.defaultHotelName}
            fallbackRoomNumbers={fallbackRoomNumbers}
            onClose={() => setShowGuestService(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
