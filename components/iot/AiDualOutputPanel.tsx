"use client";

import React, { useState } from "react";
import { RefreshCw, Loader2, ShieldCheck } from "lucide-react";
import BlockPlate from "@/components/ui/BlockPlate";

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

  const riskScore = insight?.riskScore ?? null;
  const healthScore = riskScore === null ? null : Math.max(0, 100 - riskScore);

  const isAutoAnomaly = insight?.triggerSource === "AUTO_ANOMALY";

  const formattedTime = insight?.createdAt
    ? new Date(insight.createdAt).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      {/* 1. Judul, skor, dan tombol */}
      <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-base font-medium text-slate-900">
              Saran perawatan dari AI
            </h2>
            {unitBlockCode && <BlockPlate code={unitBlockCode} />}
          </div>
          <p className="text-ui text-slate-500 mt-1">
            {formattedTime
              ? `${isAutoAnomaly ? "Dibuat otomatis karena sensor tidak normal" : "Dibuat manual"}, ${formattedTime}`
              : "Belum pernah dianalisis"}
          </p>
        </div>

        <div className="flex items-center gap-4">
          {healthScore !== null && (
            <p className="text-ui text-slate-600">
              Skor kesehatan{" "}
              <span className="font-medium tabular-nums text-slate-900">
                {healthScore} dari 100
              </span>
            </p>
          )}

          {/* Tombol Analisis Ulang AI */}
          <button
            type="button"
            onClick={handleReanalyze}
            disabled={loading || !unitId}
            className="inline-flex items-center gap-2 px-3 py-2 text-ui font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg transition-colors cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Menganalisis...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4" />
                <span>Analisis ulang</span>
              </>
            )}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-50 text-red-700 text-ui border-b border-red-100">
          {errorMsg}
        </div>
      )}

      {/* 2. Dua Kolom Berdampingan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Kolom Kiri: untuk developer dan teknisi */}
        <div className="p-5">
          <h3 className="text-ui font-medium text-slate-900">
            Untuk developer dan teknisi
          </h3>
          <p className="mt-3 text-sm text-slate-700 leading-relaxed">
            {insight?.developerAdvice ||
              "Belum ada saran. Tekan Analisis ulang untuk memulai."}
          </p>
          {riskScore !== null && (
            <p className="mt-4 text-ui text-slate-500">
              Risiko {riskScore} dari 100, prioritas{" "}
              {riskScore > 50 ? "tinggi" : "rutin"}
            </p>
          )}
        </div>

        {/* Kolom Kanan: pratinjau yang dibaca penghuni */}
        <div className="p-5">
          <h3 className="text-ui font-medium text-slate-900">
            Yang dibaca penghuni di HP
          </h3>
          <div className="mt-3 max-w-sm bg-slate-50 rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2 text-ui font-medium text-slate-900">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Saran perawatan rumah</span>
            </div>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed">
              {insight?.residentAdvice || "Belum ada saran untuk penghuni."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
