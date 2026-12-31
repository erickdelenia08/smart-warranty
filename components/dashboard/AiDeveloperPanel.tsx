"use client";

import React, { useState } from "react";
import { RefreshCw, Loader2 } from "lucide-react";
import BlockPlate from "@/components/ui/BlockPlate";

interface AiDeveloperPanelProps {
  initialAdvice: string;
  initialRiskScore: number | null;
  initialUpdatedAt: string | null;
  unitBlockCode: string;
  unitId: string;
}

export default function AiDeveloperPanel({
  initialAdvice,
  initialRiskScore,
  initialUpdatedAt,
  unitBlockCode,
  unitId,
}: AiDeveloperPanelProps) {
  const [advice, setAdvice] = useState(initialAdvice);
  const [riskScore, setRiskScore] = useState(initialRiskScore);
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt);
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

      const freshInsight = await res.json();
      setAdvice(freshInsight.developerAdvice);
      setRiskScore(freshInsight.riskScore);
      setUpdatedAt(new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan";
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full justify-between">
      <div>
        {/* Header Panel */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-slate-900">
              Saran perawatan
            </h2>
            <p className="text-ui text-slate-500 mt-1">
              Hasil analisis AI untuk satu rumah
            </p>
          </div>
          <BlockPlate code={unitBlockCode} />
        </div>

        {riskScore !== null && (
          <p className="mt-6 text-ui text-slate-600">
            Risiko kerusakan
            <span
              className={`block mt-1 text-3xl font-medium leading-none tabular-nums ${
                riskScore > 50 ? "text-amber-700" : "text-slate-900"
              }`}
            >
              {riskScore}
              <span className="text-ui font-normal text-slate-500"> dari 100</span>
            </span>
          </p>
        )}

        {errorMsg && (
          <div className="mt-4 p-3 text-ui bg-red-50 text-red-700 border border-red-200 rounded-lg">
            {errorMsg}
          </div>
        )}

        <p className="mt-4 text-base text-slate-700 leading-relaxed">
          {advice ||
            "Belum ada analisis untuk rumah ini. Tekan Analisis ulang untuk memulai."}
        </p>
      </div>

      {/* Footer & Action */}
      <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col items-start gap-3">
        <span className="text-xs text-slate-400">
          {updatedAt ? `Diperbarui ${updatedAt}` : "Belum pernah dianalisis"}
        </span>

        <button
          type="button"
          onClick={handleReanalyze}
          disabled={loading}
          className="w-full justify-center inline-flex items-center gap-2 px-3 h-11 text-ui font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
              <span>Menganalisis...</span>
            </>
          ) : (
            <>
              <RefreshCw className="w-4 h-4 text-slate-600" />
              <span>Analisis ulang</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
