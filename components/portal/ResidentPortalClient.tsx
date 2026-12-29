"use client";

import React, { useEffect, useRef, useState } from "react";
import DamageReportForm from "./DamageReportForm";
import UnitIotStatus from "./UnitIotStatus";
import ReportHistoryList, { ReportItem } from "./ReportHistoryList";
import {
  ShieldCheck,
  ShieldAlert,
  Radio,
  FileSpreadsheet,
  Activity,
  History,
  CheckCircle2,
  X,
} from "lucide-react";

export interface UnitPortalData {
  unit: {
    id: string;
    blockCode: string;
    cluster: string;
    houseType: string;
    ownerName: string | null;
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
}

interface ResidentPortalClientProps {
  token: string;
  initialData: UnitPortalData;
}

export default function ResidentPortalClient({
  token,
  initialData,
}: ResidentPortalClientProps) {
  const [data, setData] = useState<UnitPortalData>(initialData);
  const [activeTab, setActiveTab] = useState<"report" | "iot" | "history">("report");
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [accessRevoked, setAccessRevoked] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Refresh data dari API publik setelah laporan berhasil dikirim
  const refreshUnitData = async () => {
    try {
      const res = await fetch(`/api/public/units/${token}`, {
        cache: "no-store",
      });
      if (res.status === 404) {
        setAccessRevoked(true);
        return;
      }
      if (res.ok) {
        const freshData: UnitPortalData = await res.json();
        setAccessRevoked(false);
        setData(freshData);
      }
    } catch (err) {
      console.error("Gagal memperbarui data unit:", err);
    }
  };

  const handleReportSuccess = async () => {
    setSuccessToast("Laporan kerusakan berhasil dikirim! Tim teknisi akan segera meninjau tiket Anda.");
    await refreshUnitData();
    // Otomatis pindah ke Tab 3 (Riwayat)
    setActiveTab("history");

    // Auto-dismiss toast setelah 6 detik
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setSuccessToast(null);
      toastTimerRef.current = null;
    }, 6000);
  };

  const { unit, warranty, hasActiveDevice, latestSensorLog, latestAiInsight, reports } = data;

  return (
    <div className="max-w-md mx-auto min-h-screen bg-slate-50 flex flex-col text-slate-800 antialiased shadow-sm border-x border-slate-200/60">
      {/* 1. Header Identitas Unit */}
      <header className="bg-white border-b border-slate-200 px-5 pt-6 pb-5 sticky top-0 z-20 shadow-2xs">
        <div className="flex items-start justify-between gap-3 mb-2">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900 leading-none">
                Blok {unit.blockCode}
              </h1>
              {hasActiveDevice && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Sensor IoT Aktif</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1 font-medium">
              {unit.cluster} &bull; {unit.houseType}
              {unit.ownerName && <span> &bull; {unit.ownerName}</span>}
            </p>
          </div>

          <div className="p-2 rounded-xl bg-slate-100 text-slate-700">
            <Radio className="w-4 h-4 text-slate-700" />
          </div>
        </div>

        {/* Badge Status Garansi Unit */}
        <div className="pt-2">
          {warranty.isActive ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Garansi Aktif &bull; Sisa {warranty.remainingDays} Hari</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
              <span>Masa Garansi Berakhir &bull; Home Care</span>
            </div>
          )}
        </div>

        {/* 2. Navigasi 3 Tab */}
        <nav className="flex items-center gap-1 mt-4 pt-3 border-t border-slate-100">
          {/* Tab 1: Lapor Kerusakan */}
          <button
            type="button"
            onClick={() => setActiveTab("report")}
            className={`flex-1 py-2 px-2 text-center text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === "report"
                ? "bg-slate-900 text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Lapor Kerusakan</span>
          </button>

          {/* Tab 2: Kondisi Rumah (Hanya muncul jika unit memiliki IoT aktif) */}
          {hasActiveDevice && (
            <button
              type="button"
              onClick={() => setActiveTab("iot")}
              className={`flex-1 py-2 px-2 text-center text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === "iot"
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Kondisi Rumah</span>
            </button>
          )}

          {/* Tab 3: Riwayat */}
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`flex-1 py-2 px-2 text-center text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === "history"
                ? "bg-slate-900 text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Riwayat</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold leading-none ${
                activeTab === "history"
                  ? "bg-slate-800 text-white"
                  : "bg-slate-200 text-slate-700"
              }`}
            >
              {reports.length}
            </span>
          </button>
        </nav>
      </header>

      {/* Banner Peringatan Hak Akses QR Dicabut */}
      {accessRevoked && (
        <div
          role="alert"
          className="mx-4 mt-4 p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-red-900 text-xs shadow-sm"
        >
          <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold text-red-950">
              Hak Akses QR Telah Dicabut atau Diperbarui
            </p>
            <p className="text-[11px] text-red-800 mt-0.5 leading-snug">
              Tautan QR unit ini sudah tidak aktif karena pengembang telah
              mencabut atau memperbarui akses penghuni. Silakan pindai stiker QR
              terbaru dari pengembang untuk melanjutkan.
            </p>
          </div>
        </div>
      )}

      {/* Notifikasi Toast Sukses */}
      {successToast && (
        <div className="mx-4 mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-emerald-900 text-xs shadow-sm transition-all animate-in fade-in slide-in-from-top duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold text-emerald-950">Laporan Terkirim!</p>
            <p className="text-[11px] text-emerald-800 mt-0.5 leading-snug">
              {successToast}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSuccessToast(null)}
            className="text-emerald-700 hover:text-emerald-900 p-0.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Konten Tab Aktif */}
      <main className="flex-1 p-4 pb-12">
        {activeTab === "report" && (
          <DamageReportForm
            qrToken={unit.qrToken}
            warrantyIsActive={warranty.isActive}
            onSuccess={handleReportSuccess}
          />
        )}

        {activeTab === "iot" && hasActiveDevice && (
          <UnitIotStatus
            latestSensorLog={latestSensorLog}
            latestAiInsight={latestAiInsight}
          />
        )}

        {activeTab === "history" && (
          <ReportHistoryList
            reports={reports}
            onLaporBaruClick={() => setActiveTab("report")}
          />
        )}
      </main>

      {/* Footer Branding */}
      <footer className="mt-auto py-5 border-t border-slate-200/80 text-center text-slate-400 bg-white">
        <p className="text-[11px]">
          Smart Warranty Retention Kit System &bull; Portal Layanan Penghuni
        </p>
      </footer>
    </div>
  );
}
