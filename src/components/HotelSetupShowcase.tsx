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

const atlasPromiseCache = new Map<GuideAtlasKey, Promise<HTMLImageElement>>();
const loadedAtlasImages = new Map<GuideAtlasKey, HTMLImageElement>();
const imageUrlCache = new Map<string, string>();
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
      const url = imageUrlCache.get(k);
      if (url) revokeIfBlob(url);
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
  imageUrlCache.forEach((url) => revokeIfBlob(url));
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
 * Renders a generous, natural full-color real UI crop whose text-facing (left) edge
 * blends softly into the white booklet background, with a calm, understated handle-less
 * Optical Lens directly over the target icon.
 */
async function renderBlendedOpticalCropAsync(
  atlas: HTMLImageElement,
  crop: GuideCropRect,
  device: GuideDevice,
  id: string
): Promise<string> {
  const key = `${device}:${id}`;
  const cached = imageUrlCache.get(key);
  if (cached) return cached;

  const dpr = Math.min(
    2,
    Math.max(1.5, typeof window !== 'undefined' ? window.devicePixelRatio || 1.5 : 1.5)
  );
  const outW = Math.round((device === 'mobile' ? 172 : 300) * dpr);
  const outH = Math.round((device === 'mobile' ? 118 : 142) * dpr);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return '';
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Use the FULL generous crop area so surrounding UI context is unmistakable
  const srcAspect = crop.w / crop.h;
  const dstAspect = outW / outH;
  let sx = crop.x;
  let sy = crop.y;
  let sw = crop.w;
  let sh = crop.h;
  if (srcAspect > dstAspect) {
    sw = crop.h * dstAspect;
    sx = crop.x + (crop.w - sw) * crop.tx;
    sx = Math.max(crop.x, Math.min(crop.x + crop.w - sw, sx));
  } else if (srcAspect < dstAspect) {
    sh = crop.w / dstAspect;
    sy = crop.y + (crop.h - sh) * crop.ty;
    sy = Math.max(crop.y, Math.min(crop.y + crop.h - sh, sy));
  }

  const srcCx = crop.x + crop.tx * crop.w;
  const srcCy = crop.y + crop.ty * crop.h;
  const targetX = ((srcCx - sx) / sw) * outW;
  const targetY = ((srcCy - sy) / sh) * outH;
  const baseScale = Math.min(outW / sw, outH / sh);
  const iconRenderedPx = (crop.ir ?? 0.08) * Math.min(crop.w, crop.h) * baseScale;

  // 1. Base layer: crisp, FULL NATURAL COLOR real UI (no desaturation, no white wash)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(atlas, sx, sy, sw, sh, 0, 0, outW, outH);

  // 2. Smooth blend into pure white ONLY along the text-facing (left) edge
  const fadeW = outW * 0.22;
  const textEdgeFade = ctx.createLinearGradient(0, 0, fadeW, 0);
  textEdgeFade.addColorStop(0, 'rgba(255, 255, 255, 1)');
  textEdgeFade.addColorStop(0.32, 'rgba(255, 255, 255, 0.72)');
  textEdgeFade.addColorStop(0.68, 'rgba(255, 255, 255, 0.22)');
  textEdgeFade.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = textEdgeFade;
  ctx.fillRect(0, 0, fadeW, outH);

  // 3. Calm, understated Optical Lens placed directly on the same image over the icon
  const minR = (device === 'mobile' ? 23 : 27) * dpr;
  const maxR = (device === 'mobile' ? 32 : 38) * dpr;
  const radius = Math.round(
    crop.hasIcon === false
      ? (device === 'mobile' ? 26 : 30) * dpr
      : Math.max(minR, Math.min(maxR, iconRenderedPx * 1.48))
  );

  const edgePad = Math.max(6 * dpr, radius * 0.16);
  const lensX = Math.max(radius + edgePad, Math.min(outW - radius - edgePad, targetX));
  const lensY = Math.max(radius + edgePad, Math.min(outH - radius - edgePad, targetY));

  // Very gentle floating shadow (calm, not harsh)
  ctx.save();
  ctx.beginPath();
  ctx.arc(lensX, lensY, radius, 0, Math.PI * 2);
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 9 * dpr;
  ctx.shadowOffsetY = 2 * dpr;
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  const isSwitch = id === 'admHideLogin' || id === 'admHideServices';
  const isFilterArrow = id === 'companyFilter' || id === 'roomTypeFilter';
  const isRoomCard = id === 'roomCard';
  const zoom = isRoomCard
    ? 1.22
    : isSwitch
      ? 1.26
      : isFilterArrow
        ? 1.42
        : crop.hasIcon === false
          ? 1.34
          : 1.58;
  const srcHalfW = radius / baseScale / zoom;
  const srcHalfH = radius / baseScale / zoom;
  const zSw = Math.min(crop.w, srcHalfW * 2);
  const zSh = Math.min(crop.h, srcHalfH * 2);
  const zSx = Math.max(crop.x, Math.min(crop.x + crop.w - zSw, srcCx - zSw / 2));
  const zSy = Math.max(crop.y, Math.min(crop.y + crop.h - zSh, srcCy - zSh / 2));

  ctx.save();
  ctx.beginPath();
  ctx.arc(lensX, lensY, radius - 0.5 * dpr, 0, Math.PI * 2);
  ctx.clip();

  // Slightly softened color tone inside the lens so it feels calm and easy on the eyes
  if ('filter' in ctx) {
    ctx.filter = 'saturate(0.84) contrast(0.95)';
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

  // Whisper-soft frosted inner rim shading
  const domeShade = ctx.createRadialGradient(
    lensX - radius * 0.2,
    lensY - radius * 0.22,
    radius * 0.45,
    lensX,
    lensY,
    radius
  );
  domeShade.addColorStop(0, 'rgba(255, 255, 255, 0)');
  domeShade.addColorStop(0.76, 'rgba(255, 255, 255, 0)');
  domeShade.addColorStop(1, 'rgba(100, 116, 139, 0.10)');
  ctx.fillStyle = domeShade;
  ctx.fillRect(lensX - radius, lensY - radius, radius * 2, radius * 2);

  // Delicate subtle glass sheen crescent
  ctx.beginPath();
  ctx.ellipse(
    lensX - radius * 0.12,
    lensY - radius * 0.52,
    radius * 0.56,
    radius * 0.24,
    -0.22,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fill();
  ctx.restore();

  // Calm frosted-neutral hairline optical rim (no loud blue, no thick bezel, no handle)
  ctx.save();
  const rimGrad = ctx.createLinearGradient(
    lensX - radius,
    lensY - radius,
    lensX + radius,
    lensY + radius
  );
  rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
  rimGrad.addColorStop(0.5, 'rgba(148, 163, 184, 0.48)');
  rimGrad.addColorStop(1, 'rgba(100, 116, 139, 0.36)');
  ctx.beginPath();
  ctx.arc(lensX, lensY, radius, 0, Math.PI * 2);
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = Math.max(1.25, 1.5 * dpr);
  ctx.stroke();
  ctx.restore();

  const url = await canvasToWebpUrl(canvas, 0.9);
  const existing = imageUrlCache.get(key);
  if (existing) {
    revokeIfBlob(url);
    return existing;
  }
  if (url) {
    imageUrlCache.set(key, url);
  }
  return url;
}

interface GuideCropItemProps {
  atlases: DeviceAtlasMap | null;
  crop: GuideCropRect | undefined;
  device: GuideDevice;
  id: string;
  alt: string;
}

const GuideCropItem: React.FC<GuideCropItemProps> = ({
  atlases,
  crop,
  device,
  id,
  alt,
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
  const [src, setSrc] = useState<string>(() => imageUrlCache.get(cacheKey) || '');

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
      setSrc(cached);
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
        .then((url) => {
          if (!cancelled) setSrc(url);
        })
        .catch(() => {
          if (!cancelled) setSrc('');
        });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [shouldRender, atlas, crop, device, id, cacheKey]);

  return (
    <div
      ref={wrapRef}
      className="shrink-0 w-[172px] h-[118px] sm:w-[300px] sm:h-[142px] rounded-r-lg bg-white overflow-hidden"
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          decoding="async"
          className="w-full h-full object-cover block"
        />
      ) : null}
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
                return (
                  <article
                    key={item.id}
                    className={`py-3 flex items-center gap-3 sm:gap-5 ${
                      locale.dir === 'ltr' ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    <GuideCropItem
                      atlases={atlases}
                      crop={cropsMap[item.id]}
                      device={device}
                      id={item.id}
                      alt={text.title}
                    />

                    <div
                      className={`flex-1 min-w-0 space-y-1 ${
                        locale.dir === 'ltr' ? 'text-left' : 'text-right'
                      }`}
                    >
                      <h2 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-snug mb-0">
                        {text.title}
                      </h2>
                      <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed mb-0">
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
