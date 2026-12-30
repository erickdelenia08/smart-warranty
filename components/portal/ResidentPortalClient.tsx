"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useSyncExternalStore,
} from "react";
import DamageReportForm from "./DamageReportForm";
import type { BoundUnitInfo } from "@/lib/unit-access";
import UnitIotStatus from "./UnitIotStatus";
import ReportHistoryList, { ReportItem } from "./ReportHistoryList";
import NotificationBell, {
  PortalNotificationItem,
} from "./NotificationBell";
import ResidentPreferencesCard, {
  CurrentDeviceInfo,
} from "./ResidentPreferencesCard";
import DeviceLimitReached from "./DeviceLimitReached";
import {
  ShieldCheck,
  ShieldAlert,
  FileSpreadsheet,
  Activity,
  History,
  CheckCircle2,
  X,
  Settings2,
  Users,
  Download,
  RefreshCw,
} from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function subscribeStandalone(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getStandaloneSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true
  );
}

function getStandaloneServerSnapshot(): boolean {
  return false;
}

export interface UnitPortalData {
  unit: {
    id: string;
    blockCode: string;
    cluster: string;
    houseType: string;
    ownerName: string | null;
    notificationEmail?: string | null;
    bastDate: string | Date;
    warrantyDays: number;
    qrToken: string;
  };
  warranty: {
    isActive: boolean;
    remainingDays: number;
    expiredAt: string | Date;
  };
  hasActiveDevice: boolean;
  activeDevices?: Array<{
    id: string;
    deviceCode: string;
    mode: string;
    lastSeenAt: string | Date | null;
  }>;
  latestSensorLog: {
    id?: string;
    temperature: number;
    humidity: number;
    lightLux: number;
    gasLevel: number;
    alertLevel: string;
    createdAt: string | Date;
  } | null;
  latestAiInsight: {
    riskScore: number;
    residentAdvice: string;
    createdAt: string | Date;
  } | null;
  reports: ReportItem[];
  notifications: PortalNotificationItem[];
  unreadNotificationCount: number;
}

interface ResidentPortalClientProps {
  token: string;
  initialData: UnitPortalData;
  initialTab?: string;
  initialAccess: {
    isStaff: boolean;
    device: CurrentDeviceInfo | null;
    activeCount: number;
    maxDevices: number;
  };
}

type MobileTab = "iot" | "report" | "history" | "settings";
type DesktopRightTab = "report" | "history";

export default function ResidentPortalClient({
  token,
  initialData,
  initialTab,
  initialAccess,
}: ResidentPortalClientProps) {
  const [data, setData] = useState<UnitPortalData>(initialData);

  const defaultMobileTab: MobileTab =
    initialTab === "history"
      ? "history"
      : initialTab === "settings"
      ? "settings"
      : initialTab === "iot" && initialData.hasActiveDevice
      ? "iot"
      : initialData.hasActiveDevice
      ? "iot"
      : "report";

  const [mobileTab, setMobileTab] = useState<MobileTab>(defaultMobileTab);
  const [desktopRightTab, setDesktopRightTab] = useState<DesktopRightTab>(
    initialTab === "history" ? "history" : "report"
  );
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [accessRevoked, setAccessRevoked] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Access & device state (max 4 devices/unit)
  const [isStaff, setIsStaff] = useState(initialAccess.isStaff);
  const [device, setDevice] = useState<CurrentDeviceInfo | null>(
    initialAccess.device
  );
  const [activeCount, setActiveCount] = useState(initialAccess.activeCount);
  const [maxDevices, setMaxDevices] = useState(initialAccess.maxDevices);
  const [accessDenied, setAccessDenied] = useState(false);
  const [boundToOtherUnit, setBoundToOtherUnit] =
    useState<BoundUnitInfo | null>(null);
  const [deviceLeft, setDeviceLeft] = useState(false);

  // PWA install state
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installedNow, setInstalledNow] = useState(false);
  const isStandaloneFromEnv = useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    getStandaloneServerSnapshot
  );
  const isStandalone = isStandaloneFromEnv || installedNow;

  // 1. Registrasi perangkat + simpan alamat QR ke localStorage & Cookie
  useEffect(() => {
    const storageDeviceKey = `smart_warranty_device_${token}`;

    const persistHomeAddress = () => {
      try {
        window.localStorage.setItem(
          "smart_warranty_last_unit",
          JSON.stringify({
            token: initialData.unit.qrToken,
            blockCode: initialData.unit.blockCode,
            cluster: initialData.unit.cluster,
            savedAt: new Date().toISOString(),
          })
        );
      } catch {
        // Abaikan error localStorage (misal mode private ketat)
      }
    };

    const registerAccess = async () => {
      try {
        let savedDeviceToken: string | null = null;
        try {
          savedDeviceToken = window.localStorage.getItem(storageDeviceKey);
        } catch {
          savedDeviceToken = null;
        }

        const res = await fetch(`/api/public/units/${token}/access`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deviceToken: savedDeviceToken || undefined,
          }),
        });

        const json = await res.json();

        if (res.status === 403 || json.allowed === false) {
          setActiveCount(json.activeCount ?? maxDevices);
          setMaxDevices(json.maxDevices ?? 4);
          setBoundToOtherUnit(json.boundToOtherUnit ?? null);
          setAccessDenied(true);
          return;
        }

        if (res.ok && json.allowed) {
          setIsStaff(Boolean(json.isStaff));
          setActiveCount(json.activeCount ?? activeCount);
          setMaxDevices(json.maxDevices ?? 4);

          if (!json.isStaff && json.device) {
            setDevice({
              id: json.device.id,
              label: json.device.label,
              email: json.device.email,
              hasPush: Boolean(json.device.hasPush),
            });
            if (json.device.deviceToken) {
              try {
                window.localStorage.setItem(
                  storageDeviceKey,
                  json.device.deviceToken
                );
              } catch {
                // Non-blocking
              }
            }
            persistHomeAddress();
          }
        }
      } catch (err) {
        console.error("Gagal memverifikasi akses perangkat:", err);
      }
    };

    registerAccess();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // 2. Tangkap prompt install PWA
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  const handleInstallPwa = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      setInstalledNow(true);
    }
  }, [deferredPrompt]);

  // Refresh data dari API publik (manual, auto-polling, resume PWA iOS, atau saat push masuk)
  const refreshUnitData = useCallback(
    async (showSpinner = false) => {
      try {
        if (showSpinner) setIsRefreshing(true);
        const res = await fetch(`/api/public/units/${token}`, {
          cache: "no-store",
        });
        if (res.status === 404) {
          setAccessRevoked(true);
          return;
        }
        if (res.ok) {
          const freshData = (await res.json()) as UnitPortalData & {
            accessSummary?: { activeCount: number; maxDevices: number };
          };
          setAccessRevoked(false);
          setData(freshData);
          if (freshData.accessSummary) {
            setActiveCount(freshData.accessSummary.activeCount);
            setMaxDevices(freshData.accessSummary.maxDevices);
          }
        }
      } catch (err) {
        console.error("Gagal memperbarui data unit:", err);
      } finally {
        if (showSpinner) setIsRefreshing(false);
      }
    },
    [token]
  );

  // Auto-sync untuk PWA iOS (tanpa pull-to-refresh native):
  // 1) Saat app kembali ke foreground / focus / bfcache pageshow
  // 2) Saat Service Worker menerima push baru
  // 3) Polling ringan tiap 15 detik saat layar aktif
  useEffect(() => {
    if (typeof window === "undefined" || accessDenied || deviceLeft) return;

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshUnitData(false);
      }
    };
    const handleFocus = () => {
      void refreshUnitData(false);
    };
    const handlePageShow = () => {
      void refreshUnitData(false);
    };
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "SW_PUSH_RECEIVED") {
        void refreshUnitData(false);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("pageshow", handlePageShow);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleSwMessage);
    }

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshUnitData(false);
      }
    }, 15000);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("pageshow", handlePageShow);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleSwMessage);
      }
      window.clearInterval(intervalId);
    };
  }, [accessDenied, deviceLeft, refreshUnitData]);

  const handleReportSuccess = async () => {
    setSuccessToast(
      "Laporan kerusakan berhasil dikirim! Tim teknisi akan segera meninjau tiket Anda."
    );
    await refreshUnitData();
    setMobileTab("history");
    setDesktopRightTab("history");

    // Auto-dismiss toast setelah 6 detik
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setSuccessToast(null);
      toastTimerRef.current = null;
    }, 6000);
  };

  const handleLeaveDevice = async () => {
    await fetch(`/api/public/units/${token}/access`, { method: "DELETE" });
    try {
      window.localStorage.removeItem("smart_warranty_last_unit");
      window.localStorage.removeItem(`smart_warranty_device_${token}`);
    } catch {
      // Non-blocking
    }
    setDeviceLeft(true);
  };

  const handleSelectNotification = (item: PortalNotificationItem) => {
    if (item.type === "REPORT_UPDATE") {
      setMobileTab("history");
      setDesktopRightTab("history");
    } else {
      setMobileTab(data.hasActiveDevice ? "iot" : "settings");
      if (typeof window !== "undefined") {
        const el = document.getElementById("section-iot-status");
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  if (deviceLeft) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">
            Perangkat Telah Dilepas
          </h1>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            Akses perangkat ini dari{" "}
            <strong>
              Blok {data.unit.blockCode} ({data.unit.cluster})
            </strong>{" "}
            sudah dihapus dan 1 slot perangkat telah dikosongkan. Silakan pindai (scan) ulang stiker QR di rumah Anda jika ingin mengakses kembali.
          </p>
        </div>
      </div>
    );
  }

  if (accessDenied) {
    return (
      <DeviceLimitReached
        blockCode={data.unit.blockCode}
        cluster={data.unit.cluster}
        activeCount={activeCount}
        maxDevices={maxDevices}
        boundToOtherUnit={boundToOtherUnit}
      />
    );
  }

  const {
    unit,
    warranty,
    hasActiveDevice,
    latestSensorLog,
    latestAiInsight,
    reports,
    notifications,
    unreadNotificationCount,
  } = data;

  return (
    <div className="min-h-screen bg-slate-100/80 flex flex-col text-slate-800 antialiased">
      {/* 1. Header Responsif (Full-width Landscape di Desktop, Tablet Sedang, Kompak di Mobile) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-lg md:max-w-2xl lg:max-w-6xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-start lg:items-center justify-between gap-3">
            {/* Identitas Unit */}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900 leading-tight">
                  Blok {unit.blockCode}
                </h1>
                {hasActiveDevice && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Sensor Aktif</span>
                  </span>
                )}
                {warranty.isActive ? (
                  <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                    <span>
                      Garansi Aktif &bull; Sisa {warranty.remainingDays} Hari
                    </span>
                  </span>
                ) : (
                  <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold bg-slate-100 text-slate-700 border border-slate-300">
                    <ShieldAlert className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    <span>Masa Garansi Berakhir &bull; Perawatan Mandiri</span>
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-600 mt-1.5 font-medium truncate">
                {unit.cluster} &bull; {unit.houseType}
                {unit.ownerName && <span> &bull; {unit.ownerName}</span>}
              </p>
            </div>

            {/* Kanan Header: Indikator Slot, Install PWA (Desktop), Refresh, & Lonceng Notifikasi */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">
                <Users className="w-4 h-4 text-slate-500" aria-hidden="true" />
                <span>
                  {activeCount}/{maxDevices} Perangkat
                </span>
              </span>

              {!isStandalone && deferredPrompt && (
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 min-h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Simpan ke Layar Utama</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void refreshUnitData(true)}
                disabled={isRefreshing}
                aria-label="Muat ulang data rumah"
                title="Muat ulang data terbaru"
                className="min-w-11 min-h-11 p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center"
              >
                <RefreshCw
                  className={`w-5 h-5 ${isRefreshing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
              </button>

              <NotificationBell
                token={token}
                notifications={notifications}
                unreadCount={unreadNotificationCount}
                onNotificationsChange={(nextList, nextUnread) =>
                  setData((prev) => ({
                    ...prev,
                    notifications: nextList,
                    unreadNotificationCount: nextUnread,
                  }))
                }
                onSelectNotification={handleSelectNotification}
              />
            </div>
          </div>

          {/* Badge Garansi khusus Mobile */}
          <div className="pt-2.5 lg:hidden">
            {warranty.isActive ? (
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                <span>
                  Garansi Aktif &bull; Sisa {warranty.remainingDays} Hari
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-semibold bg-slate-100 text-slate-700 border border-slate-300">
                <ShieldAlert className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>Masa Garansi Berakhir &bull; Perawatan Mandiri</span>
              </div>
            )}
          </div>

          {/* Navigasi Tab Khusus Mobile & Tablet (< lg) */}
          <nav
            aria-label="Menu utama penghuni"
            className={`grid ${
              hasActiveDevice ? "grid-cols-4" : "grid-cols-3"
            } gap-1.5 mt-3.5 pt-3 border-t border-slate-100 lg:hidden`}
          >
            {hasActiveDevice && (
              <button
                type="button"
                onClick={() => setMobileTab("iot")}
                className={`min-h-12 py-2 px-1.5 text-center text-xs sm:text-sm font-semibold rounded-xl transition-colors flex flex-col items-center justify-center gap-1 cursor-pointer ${
                  mobileTab === "iot"
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Activity className="w-4 h-4" aria-hidden="true" />
                <span>Kondisi</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileTab("report")}
              className={`min-h-12 py-2 px-1.5 text-center text-xs sm:text-sm font-semibold rounded-xl transition-colors flex flex-col items-center justify-center gap-1 cursor-pointer ${
                mobileTab === "report"
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              <span>Lapor</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileTab("history")}
              className={`min-h-12 py-2 px-1.5 text-center text-xs sm:text-sm font-semibold rounded-xl transition-colors flex flex-col items-center justify-center gap-1 cursor-pointer ${
                mobileTab === "history"
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <History className="w-4 h-4" aria-hidden="true" />
              <span>Riwayat ({reports.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileTab("settings")}
              className={`min-h-12 py-2 px-1.5 text-center text-xs sm:text-sm font-semibold rounded-xl transition-colors flex flex-col items-center justify-center gap-1 cursor-pointer ${
                mobileTab === "settings"
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Settings2 className="w-4 h-4" aria-hidden="true" />
              <span>Notifikasi</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Banner Peringatan Hak Akses QR Dicabut */}
      {accessRevoked && (
        <div
          role="alert"
          className="max-w-lg md:max-w-2xl lg:max-w-6xl w-full mx-auto px-4 sm:px-6 mt-4"
        >
          <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-3 text-red-900 text-sm shadow-sm leading-relaxed">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1">
              <p className="font-bold text-red-950">
                Akses Halaman Rumah Sudah Diperbarui
              </p>
              <p className="text-sm text-red-800 mt-1">
                Tautan lama sudah tidak berlaku karena pengembang memperbarui
                akses rumah ini. Silakan pindai stiker QR terbaru dari pengelola.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Notifikasi Toast Sukses */}
      {successToast && (
        <div
          role="status"
          aria-live="polite"
          className="max-w-lg md:max-w-2xl lg:max-w-6xl w-full mx-auto px-4 sm:px-6 mt-4"
        >
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-3 text-emerald-950 text-sm shadow-sm animate-in fade-in slide-in-from-top duration-200 leading-relaxed">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1">
              <p className="font-bold text-emerald-950">Laporan Terkirim!</p>
              <p className="text-sm text-emerald-900 mt-0.5">{successToast}</p>
            </div>
            <button
              type="button"
              onClick={() => setSuccessToast(null)}
              aria-label="Tutup pesan"
              className="text-emerald-700 hover:text-emerald-900 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* 2. KONTEN UTAMA */}
      <main className="flex-1 w-full max-w-lg md:max-w-2xl lg:max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-12">
        {/* === LAYOUT MOBILE (< lg): 1 Kolom per Tab === */}
        <div className="lg:hidden space-y-4">
          {mobileTab === "iot" && hasActiveDevice && (
            <div id="section-iot-status">
              <UnitIotStatus
                latestSensorLog={latestSensorLog}
                latestAiInsight={latestAiInsight}
              />
            </div>
          )}

          {mobileTab === "report" && (
            <DamageReportForm
              qrToken={unit.qrToken}
              warrantyIsActive={warranty.isActive}
              onSuccess={handleReportSuccess}
            />
          )}

          {mobileTab === "history" && (
            <ReportHistoryList
              reports={reports}
              onLaporBaruClick={() => setMobileTab("report")}
            />
          )}

          {mobileTab === "settings" && (
            <ResidentPreferencesCard
              token={token}
              blockCode={unit.blockCode}
              isStaff={isStaff}
              unitNotificationEmail={unit.notificationEmail}
              device={device}
              activeCount={activeCount}
              maxDevices={maxDevices}
              canInstallPwa={Boolean(deferredPrompt)}
              isStandalone={isStandalone}
              onInstallPwa={handleInstallPwa}
              onDeviceUpdated={(updated) => setDevice(updated)}
              onUnitEmailUpdated={(nextEmail) =>
                setData((prev) => ({
                  ...prev,
                  unit: { ...prev.unit, notificationEmail: nextEmail },
                }))
              }
              onLeaveDevice={handleLeaveDevice}
            />
          )}
        </div>

        {/* === LAYOUT DESKTOP LANDSCAPE (lg+): 2 Kolom Lebar === */}
        <div className="hidden lg:grid lg:grid-cols-12 lg:gap-6 items-start">
          {/* Kolom Kiri (5/12): Status Sensor + Saran AI + Pengaturan Email & Push HP */}
          <div className="lg:col-span-5 space-y-5 sticky top-24">
            <div id="section-iot-status">
              {hasActiveDevice ? (
                <UnitIotStatus
                  latestSensorLog={latestSensorLog}
                  latestAiInsight={latestAiInsight}
                />
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center shadow-xs">
                  <Activity className="w-9 h-9 text-slate-300 mx-auto mb-2.5" aria-hidden="true" />
                  <h3 className="text-base font-bold text-slate-900">
                    Rumah Tanpa Pemantau Sensor
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Anda tetap dapat melaporkan kerusakan rumah dan memantau
                    perkembangan perbaikannya di sisi kanan.
                  </p>
                </div>
              )}
            </div>

            <ResidentPreferencesCard
              token={token}
              blockCode={unit.blockCode}
              isStaff={isStaff}
              unitNotificationEmail={unit.notificationEmail}
              device={device}
              activeCount={activeCount}
              maxDevices={maxDevices}
              canInstallPwa={Boolean(deferredPrompt)}
              isStandalone={isStandalone}
              onInstallPwa={handleInstallPwa}
              onDeviceUpdated={(updated) => setDevice(updated)}
              onUnitEmailUpdated={(nextEmail) =>
                setData((prev) => ({
                  ...prev,
                  unit: { ...prev.unit, notificationEmail: nextEmail },
                }))
              }
              onLeaveDevice={handleLeaveDevice}
            />
          </div>

          {/* Kolom Kanan (7/12): Workspace Form Lapor & Riwayat Perbaikan */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDesktopRightTab("report")}
                className={`min-h-11 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl transition-colors cursor-pointer ${
                  desktopRightTab === "report"
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "text-slate-700 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                <span>Lapor Kerusakan</span>
              </button>

              <button
                type="button"
                onClick={() => setDesktopRightTab("history")}
                className={`min-h-11 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl transition-colors cursor-pointer ${
                  desktopRightTab === "history"
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "text-slate-700 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <History className="w-4 h-4" aria-hidden="true" />
                <span>Riwayat Perbaikan</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-bold leading-none ${
                    desktopRightTab === "history"
                      ? "bg-slate-700 text-white"
                      : "bg-slate-200 text-slate-800"
                  }`}
                >
                  {reports.length}
                </span>
              </button>
            </div>

            {desktopRightTab === "report" ? (
              <DamageReportForm
                qrToken={unit.qrToken}
                warrantyIsActive={warranty.isActive}
                onSuccess={handleReportSuccess}
              />
            ) : (
              <ReportHistoryList
                reports={reports}
                onLaporBaruClick={() => setDesktopRightTab("report")}
              />
            )}
          </div>
        </div>
      </main>

      {/* Footer Branding */}
      <footer className="mt-auto py-4 border-t border-slate-200/80 text-center text-slate-500 bg-white">
        <p className="text-xs">
          Smart Warranty &bull; Portal Layanan Penghuni
        </p>
      </footer>
    </div>
  );
}
