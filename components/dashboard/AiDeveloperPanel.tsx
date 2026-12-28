"use client";

import React, { useState } from "react";
import { Sparkles, RefreshCw, Loader2, Building } from "lucide-react";

interface AiDeveloperPanelProps {
  initialAdvice: string;
  initialRiskScore: number;
  initialUpdatedAt: string;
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
        <div className="flex items-center justify-between pb-3 mb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-900 leading-none">
                AI Building Insights
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Rekomendasi pencegahan & pemeliharaan struktur
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-md">
              <Building className="w-3 h-3 text-slate-500" />
              <span>Unit {unitBlockCode}</span>
            </span>

            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
              Risiko: {riskScore}%
            </span>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-3 p-2 text-xs bg-red-50 text-red-700 border border-red-200 rounded-lg">
            {errorMsg}
          </div>
        )}

        {/* Content Box */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-700 leading-relaxed font-normal">
          {advice ||
            "Belum ada rekomendasi khusus. Seluruh sistem struktural unit terpantau dalam parameter operasional yang memadai."}
        </div>
      </div>

      {/* Footer & Action */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
        <span className="text-[10px] text-slate-400">
          Pembaruan: {updatedAt}
        </span>

        <button
          type="button"
          onClick={handleReanalyze}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 active:bg-slate-100 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-600" />
              <span>Menganalisis...</span>
            </>
          ) : (
            <>
              <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
              <span>Analisis Ulang</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
