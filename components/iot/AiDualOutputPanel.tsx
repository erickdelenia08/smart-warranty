"use client";

import React, { useState } from "react";
import {
  Sparkles,
  RefreshCw,
  Loader2,
  Wrench,
  Smartphone,
  ShieldCheck,
  Zap,
} from "lucide-react";

export interface AiInsightItem {
  id: string;
  unitId: string;
  riskScore: number;
  residentAdvice: string;
  developerAdvice: string;
  triggerSource: string;
  createdAt: string | Date;
}

interface AiDualOutputPanelProps {
  insight: AiInsightItem | null;
  unitId: string | null;
  unitBlockCode?: string;
  onReanalyzed: () => void;
}

export default function AiDualOutputPanel({
  insight,
  unitId,
  unitBlockCode,
  onReanalyzed,
}: AiDualOutputPanelProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleReanalyze = async () => {
    if (!unitId) return;

    try {
      setLoading(true);
      setErrorMsg(null);

      const res = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unitId }),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || "Gagal memproses analisis AI");
      }

      onReanalyzed();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan";
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const riskScore = insight?.riskScore ?? 15;
  const healthScore = Math.max(0, 100 - riskScore);

  const isAutoAnomaly = insight?.triggerSource === "AUTO_ANOMALY";

  const formattedTime = insight?.createdAt
    ? new Date(insight.createdAt).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Baru saja";

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* 1. Header Panel Dual-Output */}
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs">
            <Sparkles className="w-5 h-5 text-indigo-100" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 leading-tight">
                Panel Dual-Output AI Diagnosis
              </h2>
              {unitBlockCode && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-200 text-slate-700">
                  Unit {unitBlockCode}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Sinkronisasi cerdas antara rekomendasi developer dan instruksi warga
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Badge Skor Kesehatan Rumah (0-100) */}
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-300 shadow-2xs">
            <span className="text-[10px] font-bold uppercase text-slate-400">
              Kesehatan Rumah
            </span>
            <span className="text-xs font-extrabold text-slate-900">
              {healthScore} <span className="text-[10px] font-medium text-slate-400">/ 100</span>
            </span>
          </div>

          {/* Badge Sumber Pemicu */}
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
              isAutoAnomaly
                ? "bg-rose-50 text-rose-700 border-rose-200"
                : "bg-slate-100 text-slate-700 border-slate-300"
            }`}
          >
            {isAutoAnomaly ? (
              <>
                <Zap className="w-3 h-3 text-rose-600" />
                <span>Auto Anomali Lapis 2</span>
              </>
            ) : (
              <span>Manual Trigger</span>
            )}
          </span>

          {/* Waktu Terakhir */}
          <span className="text-[11px] text-slate-400">
            {formattedTime}
          </span>

          {/* Tombol Analisis Ulang AI */}
          <button
            type="button"
            onClick={handleReanalyze}
            disabled={loading || !unitId}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg transition-colors shadow-2xs cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Menganalisis...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Analisis Ulang AI</span>
              </>
            )}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-50 text-red-700 text-xs border-b border-red-100">
          {errorMsg}
        </div>
      )}

      {/* 2. Dua Kolom Berdampingan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Kolom Kiri: Rekomendasi Teknis Developer */}
        <div className="p-5 flex flex-col justify-between space-y-4 bg-white">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="p-1.5 rounded-lg bg-slate-100 text-slate-800">
                <Wrench className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Rekomendasi Teknis Developer &amp; Teknisi
                </h3>
                <p className="text-[11px] text-slate-400">
                  Instruksi preventif pemeliharaan struktur &amp; utilitas unit
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-700 leading-relaxed font-normal">
              {insight?.developerAdvice ||
                "Belum ada anomali terdeteksi. Sistem struktural dan sirkulasi udara unit beroperasi dalam parameter normal."}
            </div>
          </div>

          <div className="pt-2 text-[11px] text-slate-400 flex items-center justify-between border-t border-slate-100">
            <span>Indeks Risiko Terhitung: <strong>{riskScore}%</strong></span>
            <span>Prioritas Tindakan: {riskScore > 50 ? "Tinggi" : "Rutin"}</span>
          </div>
        </div>

        {/* Kolom Kanan: Pratinjau Tampilan HP Penghuni */}
        <div className="p-5 bg-slate-50/50 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Pratinjau Layar HP Penghuni
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Tampilan saat warga scan QR di stiker unit
                  </p>
                </div>
              </div>

              <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                Live di /u/[token]
              </span>
            </div>

            {/* Mockup Kartu HP Penghuni */}
            <div className="max-w-sm mx-auto bg-white rounded-xl border border-slate-300 shadow-md p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 pb-2 border-b border-slate-100">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Saran Perawatan Rumah Anda</span>
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">
                {insight?.residentAdvice ||
                  "Kondisi lingkungan rumah Anda terpantau sangat baik. Tetap buka jendela secara teratur untuk sirkulasi udara yang sehat."}
              </p>

              <div className="pt-2 text-[10px] text-slate-400 text-right">
                Otomatis diperbarui via AI Sensor
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 text-center">
            Pesan di atas terkirim secara transparan dan ramah bagi pemilik rumah.
          </div>
        </div>
      </div>
    </div>
  );
}
