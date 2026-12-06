import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clipboard,
  KeyRound,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { api, authHelpers } from '../lib/api';
import { extractFriendlyErrorMessage, SoundFX } from '../lib/utils';
import type { AppStateResponse, PlayStoreConfig } from '../types';

interface Props {
  open: boolean;
  hotelName?: string;
  onClose: () => void;
  onLicenseUpdated: () => void;
  onStateUpdated?: (next: AppStateResponse) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

type DevTab = 'license' | 'android';

export const DeveloperModal: React.FC<Props> = ({
  open,
  hotelName,
  onClose,
  onLicenseUpdated,
  onStateUpdated,
  showAlert,
}) => {
  const [googleSignedIn, setGoogleSignedIn] = useState(true);
  const [devPass, setDevPass] = useState('');
  const [verified, setVerified] = useState(false);
  const [activeTab, setActiveTab] = useState<DevTab>('license');
  const [expiryDate, setExpiryDate] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);

  const [playForm, setPlayForm] = useState<PlayStoreConfig>({
    packageName: 'com.rtm.hotel',
    sha256Fingerprints: [],
    appName: hotelName || 'rTm لإدارة الفنادق',
    shortName: 'rTm',
    versionName: '1.0.0',
  });
  const [fingerprintsText, setFingerprintsText] = useState('');
  const [twaChecks, setTwaChecks] = useState<{
    secureOrigin: boolean;
    swActive: boolean;
    manifestOk: boolean;
    assetLinksOk: boolean;
    assetLinksPreview: string;
  }>({
    secureOrigin: typeof window !== 'undefined' ? window.isSecureContext : false,
    swActive: false,
    manifestOk: false,
    assetLinksOk: false,
    assetLinksPreview: '',
  });

  const runTwaDiagnostics = async () => {
    const secureOrigin = typeof window !== 'undefined' ? window.isSecureContext : false;
    let swActive = false;
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        swActive = Boolean(reg);
      } catch {
        swActive = false;
      }
    }

    let manifestOk = false;
    try {
      const mRes = await fetch('/manifest.webmanifest', { cache: 'no-store' });
      if (mRes.ok) {
        const mJson = (await mRes.json()) as {
          short_name?: string;
          display?: string;
          icons?: Array<{ src?: string }>;
        };
        manifestOk = Boolean(
          mJson.short_name &&
            mJson.display === 'standalone' &&
            Array.isArray(mJson.icons) &&
            mJson.icons.length >= 2
        );
      }
    } catch {
      manifestOk = false;
    }

    let assetLinksOk = false;
    let assetLinksPreview = '';
    try {
      const aRes = await fetch('/.well-known/assetlinks.json', { cache: 'no-store' });
      if (aRes.ok) {
        const aText = await aRes.text();
        const aJson = JSON.parse(aText);
        assetLinksOk = Array.isArray(aJson) && aJson.length > 0;
        assetLinksPreview = JSON.stringify(aJson, null, 2);
      }
    } catch {
      assetLinksOk = false;
    }

    setTwaChecks({
      secureOrigin,
      swActive,
      manifestOk,
      assetLinksOk,
      assetLinksPreview,
    });
  };

  useEffect(() => {
    if (!open) return;
    setVerified(false);
    setDevPass('');
    setActiveTab('license');
    api
      .getDevStatus()
      .then((s) => {
        setGoogleSignedIn(s.googleSignedIn !== false);
      })
      .catch(() => undefined);
  }, [open]);

  useEffect(() => {
    if (verified && activeTab === 'android') {
      runTwaDiagnostics();
    }
  }, [verified, activeTab]);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setBusy(true);
    try {
      await authHelpers.ensureGoogleSignedIn();
      const s = await api.getDevStatus();
      setGoogleSignedIn(s.googleSignedIn !== false);
    } catch (err) {
      showAlert('خطأ', extractFriendlyErrorMessage(err, 'تعذر تسجيل الدخول بـ Google.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devPass.trim()) return showAlert('تنبيه', 'أدخل رمز المطور.', 'warn');
    setBusy(true);
    try {
      const res = await api.checkDeveloperAccess(devPass);
      if (res.success) {
        setVerified(true);
        setExpiryDate(res.expiryDate || '');
        setIsActive(res.isActive !== false);
        const pc: PlayStoreConfig = res.playConfig || {
          packageName: 'com.rtm.hotel',
          sha256Fingerprints: [],
          appName: hotelName || 'rTm لإدارة الفنادق',
          shortName: 'rTm',
          versionName: '1.0.0',
        };
        setPlayForm(pc);
        setFingerprintsText((pc.sha256Fingerprints || []).join('\n'));
      }
    } catch (err) {
      showAlert('خطأ تحقق', extractFriendlyErrorMessage(err, 'رمز المطور غير صحيح.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveExpiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.setDeveloperExpiry({
        newExpiryDate: expiryDate,
        devPassword: devPass,
        isActive,
      });
      SoundFX.playOperation();
      showAlert('تم التحديث', res.message, 'success');
      onClose();
      onLicenseUpdated();
    } catch (err) {
      showAlert('خطأ', extractFriendlyErrorMessage(err, 'تعذر الحفظ.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlayConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const fingerprints = fingerprintsText
      .split(/[\n,]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    setBusy(true);
    try {
      const res = await api.saveDeveloperPlayConfig({
        config: {
          ...playForm,
          packageName: playForm.packageName.trim(),
          sha256Fingerprints: fingerprints,
          appName: playForm.appName.trim() || hotelName || 'rTm لإدارة الفنادق',
          shortName: (playForm.shortName.trim() || 'rTm').slice(0, 12),
          versionName: playForm.versionName.trim() || '1.0.0',
        },
        devPassword: devPass,
      });
      SoundFX.playOperation();
      setPlayForm(res.playConfig);
      setFingerprintsText((res.playConfig.sha256Fingerprints || []).join('\n'));
      if (res.appState && onStateUpdated) {
        onStateUpdated(res.appState);
      }
      await runTwaDiagnostics();
      showAlert(
        'تم الحفظ',
        'تم تحديث بيانات Google Play وتحديث ملف assetlinks.json مباشرة.',
        'success'
      );
    } catch (err) {
      showAlert(
        'خطأ',
        extractFriendlyErrorMessage(err, 'تعذر حفظ إعدادات Google Play.'),
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      showAlert('تم النسخ', 'تم نسخ الأمر إلى الحافظة.', 'success');
    } catch {
      showAlert('تنبيه', 'انسخ الأمر يدوياً من المربع.', 'info');
    }
  };

  const originUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://your-hotel-domain.com';
  const bubblewrapInitCmd = `npx @bubblewrap/cli init --manifest=${originUrl}/manifest.webmanifest`;
  const bubblewrapBuildCmd = `npx @bubblewrap/cli build`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${
          verified && activeTab === 'android' ? 'max-w-3xl' : 'max-w-md'
        } max-h-[90vh] flex flex-col rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] shadow-2xl overflow-hidden transition-all`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 bg-[#0f172a] text-white shrink-0">
          <div className="flex items-center gap-2 font-bold text-sm">
            <KeyRound className="w-4 h-4 text-amber-400" />
            <span>بوابة المطور والترخيص</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/15 border border-white/30 text-white font-extrabold flex items-center justify-center cursor-pointer"
            aria-label="إغلاق"
          >
            ×
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {!googleSignedIn ? (
            <div className="space-y-4 text-center">
              <p className="text-xs text-[var(--theme-text-muted)] leading-relaxed">
                سجّل الدخول بحساب Google المالك للوصول إلى إعدادات المطور.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="btn-grad-primary w-full min-h-[44px] text-sm font-bold disabled:opacity-60"
              >
                تسجيل الدخول بحساب Google
              </button>
            </div>
          ) : !verified ? (
            <form onSubmit={handleVerify} className="space-y-4">
              <div>
                <label className="block text-xs font-bold mb-1.5">رمز المطور</label>
                <input
                  type="password"
                  autoFocus
                  value={devPass}
                  onChange={(e) => setDevPass(e.target.value)}
                  className="hotel-input w-full px-3.5 py-2.5 text-sm"
                  placeholder="أدخل رمز المطور"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="btn-grad-secondary w-full min-h-[44px] text-sm font-bold disabled:opacity-60"
              >
                تحقق
              </button>
            </form>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-1.5 mb-0">
                  <ShieldCheck className="w-4 h-4" />
                  <span>تم التحقق بنجاح.</span>
                </p>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--theme-border-soft)]">
                  <button
                    type="button"
                    onClick={() => setActiveTab('license')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      activeTab === 'license'
                        ? 'btn-grad-primary text-white shadow-xs'
                        : 'text-[var(--theme-text-muted)] hover:text-[var(--theme-text-main)]'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>ترخيص التشغيل</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('android')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      activeTab === 'android'
                        ? 'btn-grad-primary text-white shadow-xs'
                        : 'text-[var(--theme-text-muted)] hover:text-[var(--theme-text-main)]'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>إعداد تطبيق أندرويد</span>
                  </button>
                </div>
              </div>

              {activeTab === 'license' ? (
                <form onSubmit={handleSaveExpiry} className="space-y-4">
                  <label className="hotel-subtle-box flex items-center justify-between p-3 cursor-pointer">
                    <span className="text-sm font-bold">تفعيل النظام</span>
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="w-5 h-5 accent-emerald-600"
                    />
                  </label>

                  <div>
                    <label className="block text-xs font-bold mb-1.5">
                      تاريخ انتهاء الترخيص (C1)
                    </label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="hotel-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-grad-success w-full min-h-[44px] text-sm font-bold disabled:opacity-60"
                  >
                    حفظ وتحديث
                  </button>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-extrabold text-sm text-[var(--theme-accent-primary)]">
                      <Smartphone className="w-4 h-4" />
                      <span>جاهزية النشر على Google Play (TWA &amp; AssetLinks)</span>
                    </div>
                    <button
                      type="button"
                      onClick={runTwaDiagnostics}
                      className="btn-grad-info px-3 py-1.5 text-xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>إعادة الفحص</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                    {[
                      {
                        ok: twaChecks.secureOrigin,
                        label: 'اتصال HTTPS آمن',
                        detail: 'مطلوب لتطبيقات TWA',
                      },
                      {
                        ok: twaChecks.manifestOk,
                        label: 'ملف manifest.webmanifest',
                        detail: 'Standalone + أيقونات 192/512',
                      },
                      {
                        ok: twaChecks.swActive,
                        label: 'Service Worker نشط',
                        detail: 'العمل دون اتصال والتخزين المؤقت',
                      },
                      {
                        ok: twaChecks.assetLinksOk,
                        label: 'assetlinks.json مباشر',
                        detail: 'التحقق التلقائي من ملكية النطاق',
                      },
                    ].map((chk) => (
                      <div
                        key={chk.label}
                        className="hotel-subtle-box p-3 flex items-start gap-2"
                      >
                        {chk.ok ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="font-extrabold">{chk.label}</div>
                          <div className="text-[11px] text-[var(--theme-text-muted)]">
                            {chk.detail}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <form
                      onSubmit={handleSavePlayConfig}
                      className="hotel-subtle-box p-4 space-y-3 text-sm"
                    >
                      <div className="flex items-center gap-2 font-extrabold text-xs">
                        <QrCode className="w-4 h-4 text-emerald-600" />
                        <span>ربط حزمة أندرويد (.well-known/assetlinks.json)</span>
                      </div>

                      <div>
                        <label className="block text-xs font-bold mb-1">
                          اسم الحزمة (Package Name)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={playForm.packageName}
                          onChange={(e) =>
                            setPlayForm({ ...playForm, packageName: e.target.value })
                          }
                          placeholder="com.rtm.hotel"
                          className="hotel-input w-full px-3 py-2 text-xs font-mono-nums"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-xs font-bold mb-1">اسم التطبيق</label>
                          <input
                            type="text"
                            value={playForm.appName}
                            onChange={(e) =>
                              setPlayForm({ ...playForm, appName: e.target.value })
                            }
                            className="hotel-input w-full px-2.5 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold mb-1">الاسم المختصر</label>
                          <input
                            type="text"
                            maxLength={12}
                            value={playForm.shortName}
                            onChange={(e) =>
                              setPlayForm({ ...playForm, shortName: e.target.value })
                            }
                            className="hotel-input w-full px-2.5 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold mb-1">الإصدار</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={playForm.versionName}
                            onChange={(e) =>
                              setPlayForm({ ...playForm, versionName: e.target.value })
                            }
                            className="hotel-input w-full px-2.5 py-2 text-xs font-mono-nums"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold mb-1">
                          بصمات التوقيع SHA-256 (Google Play App Signing Key)
                        </label>
                        <textarea
                          rows={2}
                          dir="ltr"
                          value={fingerprintsText}
                          onChange={(e) => setFingerprintsText(e.target.value)}
                          placeholder="AA:BB:CC:..."
                          className="hotel-input w-full px-3 py-2 text-xs font-mono-nums"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="btn-grad-primary w-full py-2 text-xs"
                      >
                        حفظ وتحديث إعدادات Google Play
                      </button>
                    </form>

                    <div className="hotel-subtle-box p-4 space-y-2.5 text-xs">
                      <div className="font-extrabold">
                        أوامر بناء حزمة Android (.aab) عبر Bubblewrap:
                      </div>
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950 text-sky-300 font-mono-nums text-[11px]">
                        <code dir="ltr" className="truncate">
                          {bubblewrapInitCmd}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyCommand(bubblewrapInitCmd)}
                          className="p-1.5 rounded-lg bg-white/10 text-white shrink-0 cursor-pointer"
                          title="نسخ"
                        >
                          <Clipboard className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950 text-sky-300 font-mono-nums text-[11px]">
                        <code dir="ltr">{bubblewrapBuildCmd}</code>
                        <button
                          type="button"
                          onClick={() => copyCommand(bubblewrapBuildCmd)}
                          className="p-1.5 rounded-lg bg-white/10 text-white shrink-0 cursor-pointer"
                          title="نسخ"
                        >
                          <Clipboard className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {twaChecks.assetLinksPreview && (
                        <pre
                          dir="ltr"
                          className="text-[11px] font-mono-nums max-h-28 overflow-auto p-2.5 rounded-xl bg-slate-950 text-emerald-300 mb-0"
                        >
                          {twaChecks.assetLinksPreview}
                        </pre>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
