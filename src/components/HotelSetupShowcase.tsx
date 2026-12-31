import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DESKTOP_CROPS,
  GUIDE_ITEMS,
  GUIDE_LOCALES,
  MOBILE_CROPS,
  resolveInitialGuideLang,
  type GuideAtlasKey,
  type GuideCropRect,
  type GuideDevice,
  type GuideLang,
} from '../lib/guideContent';
import { useI18n } from '../lib/i18n';
import desktopAtlasAUrl from '../assets/guide/desktop-atlas-a.webp';
import desktopAtlasBUrl from '../assets/guide/desktop-atlas-b.webp';
import mobileAtlasAUrl from '../assets/guide/mobile-atlas-a.webp';
import mobileAtlasBUrl from '../assets/guide/mobile-atlas-b.webp';

interface HotelSetupShowcaseProps {
  onComplete: () => void;
  mode?: 'setup' | 'overlay';
}

const GUIDE_LANG_STORAGE_KEY = 'rtm_guide_lang';

const GUIDE_LANG_OPTIONS: Array<{ id: GuideLang; label: string }> = [
  { id: 'ar', label: 'العربية' },
  { id: 'ckb', label: 'سۆرانی' },
  { id: 'kmr', label: 'بادینی' },
  { id: 'en', label: 'English' },
];

const ATLAS_URLS: Record<GuideAtlasKey, string> = {
  'desktop-atlas-a': desktopAtlasAUrl,
  'desktop-atlas-b': desktopAtlasBUrl,
  'mobile-atlas-a': mobileAtlasAUrl,
  'mobile-atlas-b': mobileAtlasBUrl,
};

type DeviceAtlasMap = Partial<Record<GuideAtlasKey, HTMLImageElement>>;

interface RenderedCropResult {
  url: string;
  lensYNorm: number;
}

const atlasPromiseCache = new Map<GuideAtlasKey, Promise<HTMLImageElement>>();
const loadedAtlasImages = new Map<GuideAtlasKey, HTMLImageElement>();
const imageUrlCache = new Map<string, RenderedCropResult>();
let activeGuideMounts = 0;
let pendingReleaseTimer: number | null = null;

function isValidGuideLang(val: string | null): val is GuideLang {
  return val === 'ar' || val === 'ckb' || val === 'kmr' || val === 'en';
}

function readStoredGuideLang(fallback: GuideLang): GuideLang {
  try {
    const saved = window.localStorage.getItem(GUIDE_LANG_STORAGE_KEY);
    if (isValidGuideLang(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return fallback;
}

function saveGuideLang(lang: GuideLang) {
  try {
    window.localStorage.setItem(GUIDE_LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
}

function revokeIfBlob(url: string) {
  if (url.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore already-revoked URLs
    }
  }
}

function releaseAtlasKeys(keys: GuideAtlasKey[]) {
  keys.forEach((key) => {
    atlasPromiseCache.delete(key);
    const img = loadedAtlasImages.get(key);
    if (img) {
      img.src = '';
      loadedAtlasImages.delete(key);
    }
  });
}

function releaseDeviceCache(device: GuideDevice) {
  const keys: GuideAtlasKey[] =
    device === 'mobile'
      ? ['mobile-atlas-a', 'mobile-atlas-b']
      : ['desktop-atlas-a', 'desktop-atlas-b'];
  releaseAtlasKeys(keys);
  const prefix = `${device}:`;
  Array.from(imageUrlCache.keys()).forEach((k) => {
    if (k.startsWith(prefix)) {
      const entry = imageUrlCache.get(k);
      if (entry?.url) revokeIfBlob(entry.url);
      imageUrlCache.delete(k);
    }
  });
}

function releaseAllGuideMemory() {
  releaseAtlasKeys([
    'desktop-atlas-a',
    'desktop-atlas-b',
    'mobile-atlas-a',
    'mobile-atlas-b',
  ]);
  imageUrlCache.forEach((entry) => revokeIfBlob(entry.url));
  imageUrlCache.clear();
}

function loadSingleAtlas(key: GuideAtlasKey): Promise<HTMLImageElement> {
  const cached = atlasPromiseCache.get(key);
  if (cached) return cached;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (atlasPromiseCache.get(key) !== promise) {
        img.src = '';
        reject(new Error('Atlas load cancelled'));
        return;
      }
      loadedAtlasImages.set(key, img);
      resolve(img);
    };
    img.onerror = (err) => {
      if (atlasPromiseCache.get(key) === promise) {
        atlasPromiseCache.delete(key);
      }
      reject(err);
    };
    img.src = ATLAS_URLS[key];
  });
  atlasPromiseCache.set(key, promise);
  return promise;
}

async function loadDeviceAtlases(device: GuideDevice): Promise<DeviceAtlasMap> {
  releaseDeviceCache(device === 'mobile' ? 'desktop' : 'mobile');
  const keys: GuideAtlasKey[] =
    device === 'mobile'
      ? ['mobile-atlas-a', 'mobile-atlas-b']
      : ['desktop-atlas-a', 'desktop-atlas-b'];
  const imgs = await Promise.all(keys.map((k) => loadSingleAtlas(k)));
  const map: DeviceAtlasMap = {};
  keys.forEach((k, i) => {
    map[k] = imgs[i];
  });
  return map;
}

function canvasToWebpUrl(canvas: HTMLCanvasElement, quality: number): Promise<string> {
  return new Promise((resolve) => {
    const finish = (url: string) => {
      canvas.width = 0;
      canvas.height = 0;
      resolve(url);
    };
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            finish(URL.createObjectURL(blob));
          } else {
            try {
              finish(canvas.toDataURL('image/webp', quality));
            } catch {
              finish('');
            }
          }
        },
        'image/webp',
        quality
      );
    } else {
      try {
        finish(canvas.toDataURL('image/webp', quality));
      } catch {
        finish('');
      }
    }
  });
}

/**
 * Renders a compact, calm full-color real UI crop whose edges blend softly into the
 * white booklet page, with a small, tight handle-less Optical Lens focused exclusively
 * over the target icon or control.
 */
async function renderBlendedOpticalCropAsync(
  atlas: HTMLImageElement,
  crop: GuideCropRect,
  device: GuideDevice,
  id: string
): Promise<RenderedCropResult> {
  const key = `${device}:${id}`;
  const cached = imageUrlCache.get(key);
  if (cached) return cached;

  const dpr = Math.min(
    2,
    Math.max(1.5, typeof window !== 'undefined' ? window.devicePixelRatio || 1.5 : 1.5)
  );
  // Preserve natural crop ratios (mobile ~1.456:1, desktop ~2.11:1) at calm compact booklet sizes
  const outW = Math.round((device === 'mobile' ? 134 : 216) * dpr);
  const outH = Math.round((device === 'mobile' ? 92 : 102) * dpr);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return { url: '', lensYNorm: crop.ty };
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Scale source coordinates proportionally to actual atlas resolution (base width 3960px)
  const atlasScale = atlas.naturalWidth > 0 ? atlas.naturalWidth / 3960 : 1;
  const cx = crop.x * atlasScale;
  const cy = crop.y * atlasScale;
  const cw = crop.w * atlasScale;
  const ch = crop.h * atlasScale;

  // Preserve full crop framing so surrounding UI context stays clear and accurate
  const srcAspect = cw / ch;
  const dstAspect = outW / outH;
  let sx = cx;
  let sy = cy;
  let sw = cw;
  let sh = ch;
  if (srcAspect > dstAspect) {
    sw = ch * dstAspect;
    sx = cx + (cw - sw) * crop.tx;
    sx = Math.max(cx, Math.min(cx + cw - sw, sx));
  } else if (srcAspect < dstAspect) {
    sh = cw / dstAspect;
    sy = cy + (ch - sh) * crop.ty;
    sy = Math.max(cy, Math.min(cy + ch - sh, sy));
  }

  const srcCx = cx + crop.tx * cw;
  const srcCy = cy + crop.ty * ch;
  const targetX = ((srcCx - sx) / sw) * outW;
  const targetY = ((srcCy - sy) / sh) * outH;
  const baseScale = Math.min(outW / sw, outH / sh);
  const iconRenderedPx = (crop.ir ?? 0.08) * Math.min(cw, ch) * baseScale;

  // 1. Base layer: crisp, natural-color real UI screenshot
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(atlas, sx, sy, sw, sh, 0, 0, outW, outH);

  // 2. Small, tight, calm handle-less Optical Lens geometry (computed before edge fade so left-side icons stay crisp)
  const minR = (device === 'mobile' ? 14 : 17) * dpr;
  const maxR = (device === 'mobile' ? 20 : 24) * dpr;
  const radius = Math.round(
    crop.hasIcon === false
      ? (device === 'mobile' ? 17 : 20) * dpr
      : Math.max(minR, Math.min(maxR, iconRenderedPx * 1.15))
  );

  const edgePad = Math.max(4 * dpr, radius * 0.14);
  const lensX = Math.max(radius + edgePad, Math.min(outW - radius - edgePad, targetX));
  const lensY = Math.max(radius + edgePad, Math.min(outH - radius - edgePad, targetY));

  // 3. Soft edge integration into pure white booklet background (never washes over left-edge icons)
  const maxLeftFade = Math.max(6 * dpr, Math.min(outW * 0.14, lensX - radius * 0.92));
  if (maxLeftFade > 4 * dpr) {
    const textEdgeFade = ctx.createLinearGradient(0, 0, maxLeftFade, 0);
    textEdgeFade.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    textEdgeFade.addColorStop(0.45, 'rgba(255, 255, 255, 0.42)');
    textEdgeFade.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = textEdgeFade;
    ctx.fillRect(0, 0, maxLeftFade, outH);
  }
  const fadeV = Math.round(outH * 0.06);
  const topFade = ctx.createLinearGradient(0, 0, 0, fadeV);
  topFade.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  topFade.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, outW, fadeV);

  const botFade = ctx.createLinearGradient(0, outH - fadeV, 0, outH);
  botFade.addColorStop(0, 'rgba(255, 255, 255, 0)');
  botFade.addColorStop(1, 'rgba(255, 255, 255, 0.72)');
  ctx.fillStyle = botFade;
  ctx.fillRect(0, outH - fadeV, outW, fadeV);

  const fadeR = Math.round(outW * 0.035);
  const rightFade = ctx.createLinearGradient(outW - fadeR, 0, outW, 0);
  rightFade.addColorStop(0, 'rgba(255, 255, 255, 0)');
  rightFade.addColorStop(1, 'rgba(255, 255, 255, 0.6)');
  ctx.fillStyle = rightFade;
  ctx.fillRect(outW - fadeR, 0, fadeR, outH);

  // Subtle floating lift shadow under the lens (calm and understated)
  ctx.save();
  ctx.beginPath();
  ctx.arc(lensX, lensY, radius, 0, Math.PI * 2);
  ctx.shadowColor = 'rgba(15, 23, 42, 0.11)';
  ctx.shadowBlur = 5 * dpr;
  ctx.shadowOffsetY = 1 * dpr;
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  const isSwitch = id === 'admHideLogin' || id === 'admHideServices';
  const isFilterArrow = id === 'companyFilter' || id === 'roomTypeFilter';
  const isRoomCard = id === 'roomCard';
  const zoom = isRoomCard
    ? 1.18
    : isSwitch
      ? 1.24
      : isFilterArrow
        ? 1.36
        : crop.hasIcon === false
          ? 1.28
          : 1.44;
  const srcHalfW = radius / baseScale / zoom;
  const srcHalfH = radius / baseScale / zoom;
  const zSw = Math.min(cw, srcHalfW * 2);
  const zSh = Math.min(ch, srcHalfH * 2);
  const zSx = Math.max(cx, Math.min(cx + cw - zSw, srcCx - zSw / 2));
  const zSy = Math.max(cy, Math.min(cy + ch - zSh, srcCy - zSh / 2));

  ctx.save();
  ctx.beginPath();
  ctx.arc(lensX, lensY, radius - 0.5 * dpr, 0, Math.PI * 2);
  ctx.clip();

  if ('filter' in ctx) {
    ctx.filter = 'saturate(0.9) contrast(0.97)';
  }
  ctx.drawImage(
    atlas,
    zSx,
    zSy,
    zSw,
    zSh,
    lensX - radius,
    lensY - radius,
    radius * 2,
    radius * 2
  );
  if ('filter' in ctx) {
    ctx.filter = 'none';
  }

  // Whisper-soft inner glass shading
  const domeShade = ctx.createRadialGradient(
    lensX - radius * 0.2,
    lensY - radius * 0.22,
    radius * 0.5,
    lensX,
    lensY,
    radius
  );
  domeShade.addColorStop(0, 'rgba(255, 255, 255, 0)');
  domeShade.addColorStop(0.78, 'rgba(255, 255, 255, 0)');
  domeShade.addColorStop(1, 'rgba(100, 116, 139, 0.09)');
  ctx.fillStyle = domeShade;
  ctx.fillRect(lensX - radius, lensY - radius, radius * 2, radius * 2);

  // Subtle top sheen
  ctx.beginPath();
  ctx.ellipse(
    lensX - radius * 0.1,
    lensY - radius * 0.54,
    radius * 0.5,
    radius * 0.2,
    -0.2,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fill();
  ctx.restore();

  // Delicate hairline optical rim (no handle, no bright borders)
  ctx.save();
  const rimGrad = ctx.createLinearGradient(
    lensX - radius,
    lensY - radius,
    lensX + radius,
    lensY + radius
  );
  rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  rimGrad.addColorStop(0.5, 'rgba(148, 163, 184, 0.42)');
  rimGrad.addColorStop(1, 'rgba(100, 116, 139, 0.30)');
  ctx.beginPath();
  ctx.arc(lensX, lensY, radius, 0, Math.PI * 2);
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = Math.max(1, 1.1 * dpr);
  ctx.stroke();
  ctx.restore();

  const url = await canvasToWebpUrl(canvas, 0.9);
  const lensYNorm = Math.max(0.12, Math.min(0.88, lensY / outH));
  const existing = imageUrlCache.get(key);
  if (existing) {
    revokeIfBlob(url);
    return existing;
  }
  const result: RenderedCropResult = { url, lensYNorm };
  if (url) {
    imageUrlCache.set(key, result);
  }
  return result;
}

interface GuideCropItemProps {
  atlases: DeviceAtlasMap | null;
  crop: GuideCropRect | undefined;
  device: GuideDevice;
  id: string;
  alt: string;
  onLensReady?: (id: string, lensYNorm: number) => void;
}

const GuideCropItem: React.FC<GuideCropItemProps> = ({
  atlases,
  crop,
  device,
  id,
  alt,
  onLensReady,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const atlas = crop && atlases ? atlases[crop.atlas] || null : null;
  const cacheKey = `${device}:${id}`;
  const [shouldRender, setShouldRender] = useState(
    () =>
      imageUrlCache.has(cacheKey) ||
      typeof window === 'undefined' ||
      typeof IntersectionObserver === 'undefined'
  );
  const [src, setSrc] = useState<string>(() => imageUrlCache.get(cacheKey)?.url || '');

  useEffect(() => {
    if (shouldRender) return;
    const node = wrapRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldRender(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldRender(true);
          observer.disconnect();
        }
      },
      { rootMargin: '220px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldRender]);

  useEffect(() => {
    const cached = imageUrlCache.get(cacheKey);
    if (cached) {
      setSrc(cached.url);
      onLensReady?.(id, cached.lensYNorm);
      return;
    }
    if (!shouldRender || !atlas || !crop) {
      setSrc('');
      return;
    }
    let cancelled = false;
    const rafId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      renderBlendedOpticalCropAsync(atlas, crop, device, id)
        .then((res) => {
          if (!cancelled) {
            setSrc(res.url);
            if (res.url) onLensReady?.(id, res.lensYNorm);
          }
        })
        .catch(() => {
          if (!cancelled) setSrc('');
        });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [shouldRender, atlas, crop, device, id, cacheKey, onLensReady]);

  return (
    <div
      ref={wrapRef}
      className="shrink-0 w-[104px] h-[68px] sm:w-[156px] sm:h-[74px] bg-white overflow-hidden flex items-center justify-center"
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          decoding="async"
          className="w-full h-full object-contain block"
        />
      ) : null}
    </div>
  );
};

interface DiagonalConnectorProps {
  id: string;
  lensYNorm: number;
}

/**
 * Hairline diagonal connector flowing from the lower corner of the left text block
 * upward toward the opposite upper corner facing the target icon/lens.
 * Renders cleanly between text and screenshot in both RTL and LTR.
 */
const DiagonalConnector: React.FC<DiagonalConnectorProps> = ({ id, lensYNorm }) => {
  const gradId = `rtm-conn-${id}`;
  // Subtle upward angle biased softly by target vertical position (always bottom-left -> upper-right)
  const yEnd = Math.round(14 + Math.min(1, Math.max(0, lensYNorm)) * 16);
  return (
    <div
      aria-hidden="true"
      className="shrink-0 w-5 sm:w-9 self-stretch pointer-events-none select-none flex items-center"
    >
      <svg
        viewBox="0 0 40 100"
        preserveAspectRatio="none"
        className="w-full h-full block overflow-visible"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="84" x2="40" y2={yEnd} gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="rgba(100, 116, 139, 0.08)" />
            <stop offset="30%" stopColor="rgba(100, 116, 139, 0.30)" />
            <stop offset="76%" stopColor="rgba(100, 116, 139, 0.24)" />
            <stop offset="100%" stopColor="rgba(100, 116, 139, 0.06)" />
          </linearGradient>
        </defs>
        <line
          x1="1"
          y1="82"
          x2="39"
          y2={yEnd}
          stroke={`url(#${gradId})`}
          strokeWidth="0.9"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
};

export const HotelSetupShowcase: React.FC<HotelSetupShowcaseProps> = ({
  onComplete,
  mode = 'setup',
}) => {
  const { lang: appLang } = useI18n();
  const [guideLang, setGuideLang] = useState<GuideLang>(() =>
    readStoredGuideLang(resolveInitialGuideLang(appLang))
  );
  const [loadError, setLoadError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [device, setDevice] = useState<GuideDevice>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'desktop'
  );
  const [atlases, setAtlases] = useState<DeviceAtlasMap | null>(null);
  const [lensYMap, setLensYMap] = useState<Record<string, number>>({});

  const handleLensReady = React.useCallback((id: string, lensYNorm: number) => {
    setLensYMap((prev) => (prev[id] === lensYNorm ? prev : { ...prev, [id]: lensYNorm }));
  }, []);

  const handleSelectLang = (next: GuideLang) => {
    setGuideLang(next);
    saveGuideLang(next);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setDevice(mq.matches ? 'mobile' : 'desktop');
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    activeGuideMounts += 1;
    if (pendingReleaseTimer !== null) {
      window.clearTimeout(pendingReleaseTimer);
      pendingReleaseTimer = null;
    }
    return () => {
      activeGuideMounts = Math.max(0, activeGuideMounts - 1);
      if (activeGuideMounts === 0) {
        pendingReleaseTimer = window.setTimeout(() => {
          pendingReleaseTimer = null;
          if (activeGuideMounts === 0) releaseAllGuideMemory();
        }, 0);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    setAtlases(null);
    setLensYMap({});
    setLoadError(false);
    loadDeviceAtlases(device)
      .then((map) => {
        if (active) setAtlases(map);
      })
      .catch(() => {
        if (active) {
          setAtlases(null);
          setLoadError(true);
        }
      });
    return () => {
      active = false;
    };
  }, [device, reloadNonce]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mode === 'overlay') onComplete();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onComplete]);

  const locale = GUIDE_LOCALES[guideLang];
  const cropsMap = device === 'mobile' ? MOBILE_CROPS : DESKTOP_CROPS;
  const kurdishFontClass = locale.isKurdish ? "font-['Segoe_UI',sans-serif]" : '';

  const items = useMemo(() => {
    return GUIDE_ITEMS.filter((item) => {
      if (item.onlyDevice && item.onlyDevice !== device) return false;
      if (!cropsMap[item.id]) return false;
      return Boolean(locale.items[item.id]);
    });
  }, [device, cropsMap, locale]);

  return (
    <div
      dir={locale.dir}
      className={`w-full max-w-3xl mx-auto px-3 sm:px-5 ${kurdishFontClass}`}
    >
      <div className="rounded-xl bg-white text-slate-900 border border-slate-200/80 overflow-hidden">
        <header className="px-4 sm:px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight mb-0">
              {locale.headerTitle}
            </h1>
            <div className="inline-flex items-center gap-1">
              {GUIDE_LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectLang(opt.id)}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                    guideLang === opt.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onComplete}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            {mode === 'setup' ? locale.skipBtn : locale.closeBtn}
          </button>
        </header>

        <div className="px-4 sm:px-5 bg-white">
          {loadError ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-xs sm:text-sm text-slate-600 mb-0">{locale.loadErrorText}</p>
              <button
                type="button"
                onClick={() => {
                  releaseDeviceCache(device);
                  setReloadNonce((n) => n + 1);
                }}
                className="px-4 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
              >
                {locale.retryBtn}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {items.map((item) => {
                const text = locale.items[item.id];
                const desc = (device === 'mobile' && text.mobileDesc) || text.desc;
                const crop = cropsMap[item.id];
                const lensYNorm = lensYMap[item.id] ?? crop?.ty ?? 0.5;
                return (
                  <article
                    key={item.id}
                    className={`py-2.5 sm:py-3 flex items-center ${
                      locale.dir === 'ltr' ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    <GuideCropItem
                      atlases={atlases}
                      crop={crop}
                      device={device}
                      id={item.id}
                      alt={text.title}
                      onLensReady={handleLensReady}
                    />

                    <DiagonalConnector id={`${device}-${item.id}`} lensYNorm={lensYNorm} />

                    <div
                      className={`flex-1 min-w-0 space-y-1 ${
                        locale.dir === 'ltr' ? 'text-left' : 'text-right'
                      }`}
                    >
                      <h2 className="text-[13px] sm:text-sm font-bold text-slate-900 leading-snug mb-0">
                        {text.title}
                      </h2>
                      <p className="text-[11.5px] sm:text-[12.5px] text-slate-600 leading-relaxed mb-0">
                        {desc}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <footer className="px-4 sm:px-5 py-3 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onComplete}
            className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            {mode === 'setup' ? locale.skipBtn : locale.closeBtn}
          </button>
        </footer>
      </div>
    </div>
  );
};
