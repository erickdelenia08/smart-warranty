"use client";

import React, { useMemo, useState } from "react";
import {
  Sparkles,
  RefreshCw,
  Loader2,
  Building,
  Cpu,
  ClipboardList,
} from "lucide-react";
import type {
  OverviewAiInsightsPayload,
  OverviewAiUnitItem,
} from "@/lib/ai";

type AiSourceMode = "iot" | "report";

interface AiDeveloperPanelProps {
  initialData: OverviewAiInsightsPayload;
}

function formatInsightTime(isoDate: string | null | undefined): string {
  if (!isoDate) return "Belum ada analisis";
  return new Date(isoDate).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getSourceBadge(
  mode: AiSourceMode,
  triggerSource: string | undefined
): { label: string; className: string } {
  if (mode === "report") {
    return {
      label: "Sumber: Laporan User",
      className: "bg-blue-50 text-blue-700 border-blue-200",
    };
  }
  if (triggerSource === "AUTO_ANOMALY") {
    return {
      label: "Sumber: Anomali IoT",
      className: "bg-orange-50 text-orange-700 border-orange-200",
    };
  }
  if (triggerSource === "MANUAL") {
    return {
      label: "Sumber: Analisis Manual",
      className: "bg-violet-50 text-violet-700 border-violet-200",
    };
  }
  return {
    label: "Sumber: Pemantauan IoT",
    className: "bg-slate-100 text-slate-700 border-slate-200",
  };
}

export default function AiDeveloperPanel({
  initialData,
}: AiDeveloperPanelProps) {
  const [data, setData] = useState<OverviewAiInsightsPayload>(initialData);

  // Default ke tab Anomali IoT jika ada unit IoT; fallback ke Laporan User jika kosong
  const [mode, setMode] = useState<AiSourceMode>(() => {
    if (initialData.iotUnits.length > 0) return "iot";
    if (initialData.reportUnits.length > 0) return "report";
    return "iot";
  });

  const [selectedIotUnitId, setSelectedIotUnitId] = useState<string>(
    initialData.defaultIotUnitId || initialData.iotUnits[0]?.id || ""
  );
  const [selectedReportUnitId, setSelectedReportUnitId] = useState<string>(
    initialData.defaultReportUnitId || initialData.reportUnits[0]?.id || ""
  );

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeUnits: OverviewAiUnitItem[] =
    mode === "iot" ? data.iotUnits : data.reportUnits;

  const activeSelectedUnitId =
    mode === "iot" ? selectedIotUnitId : selectedReportUnitId;

  const setActiveSelectedUnitId = (nextId: string) => {
    if (mode === "iot") {
      setSelectedIotUnitId(nextId);
    } else {
      setSelectedReportUnitId(nextId);
    }
  };

  // Kelompokkan unit pada mode aktif per Blok (cluster)
  const clusters = useMemo(() => {
    const map = new Map<string, OverviewAiUnitItem[]>();
    for (const unit of activeUnits) {
      const key = unit.cluster.trim() || "Lainnya";
      const existing = map.get(key);
      if (existing) {
        existing.push(unit);
      } else {
        map.set(key, [unit]);
      }
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b, "id"))
      .map(([clusterName, items]) => ({
        clusterName,
        units: [...items].sort((a, b) =>
          a.blockCode.localeCompare(b.blockCode, "id")
        ),
      }));
  }, [activeUnits]);

  const selectedUnit = useMemo(() => {
    return (
      activeUnits.find((u) => u.id === activeSelectedUnitId) ||
      activeUnits[0] ||
      null
    );
  }, [activeUnits, activeSelectedUnitId]);

  const selectedClusterName =
    selectedUnit?.cluster.trim() || clusters[0]?.clusterName || "";

  const unitsInSelectedCluster = useMemo(() => {
    return (
      clusters.find((c) => c.clusterName === selectedClusterName)?.units || []
    );
  }, [clusters, selectedClusterName]);

  const handleClusterChange = (nextCluster: string) => {
    const group = clusters.find((c) => c.clusterName === nextCluster);
    if (group && group.units[0]) {
      setActiveSelectedUnitId(group.units[0].id);
      setErrorMsg(null);
    }
  };

  const handleRefresh = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);

      const res = await fetch("/api/ai/insights", {
        method: "GET",
        cache: "no-store",
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errJson.error || "Gagal memuat saran AI terbaru");
      }

      const fresh = (await res.json()) as OverviewAiInsightsPayload;
      setData(fresh);

      setSelectedIotUnitId((prev) =>
        prev && fresh.iotUnits.some((u) => u.id === prev)
          ? prev
          : fresh.defaultIotUnitId || fresh.iotUnits[0]?.id || ""
      );
      setSelectedReportUnitId((prev) =>
        prev && fresh.reportUnits.some((u) => u.id === prev)
          ? prev
          : fresh.defaultReportUnitId || fresh.reportUnits[0]?.id || ""
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan";
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const latestInsight = selectedUnit?.latestInsight ?? null;
  const riskScore = latestInsight?.riskScore ?? null;
  const riskBadgeClass =
    riskScore === null
      ? "bg-slate-100 text-slate-600 border-slate-200"
      : riskScore >= 60
      ? "bg-red-50 text-red-800 border-red-200"
      : riskScore >= 35
      ? "bg-amber-50 text-amber-800 border-amber-200"
      : "bg-emerald-50 text-emerald-800 border-emerald-200";

  const sourceBadge = getSourceBadge(mode, latestInsight?.triggerSource);

  return (
    <div className="flex flex-col h-full justify-between">
      <div>
        {/* Header Panel */}
        <div className="flex items-start justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-900 leading-none">
                AI Building Insights
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5">
                {mode === "iot"
                  ? "Saran teknis dari anomali sensor IoT"
                  : "Saran teknis dari laporan kerusakan penghuni"}
              </p>
            </div>
          </div>

          {selectedUnit && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-md">
                <Building className="w-3 h-3 text-slate-500" aria-hidden="true" />
                <span>{selectedUnit.blockCode}</span>
              </span>

              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${riskBadgeClass}`}
              >
                Risiko: {riskScore !== null ? `${riskScore}%` : "—"}
              </span>
            </div>
          )}
        </div>

        {/* Mode Switcher: Anomali IoT vs Laporan User */}
        <div
          role="tablist"
          aria-label="Sumber AI Building Insights"
          className="grid grid-cols-2 gap-1.5 p-1 mb-3 bg-slate-100 rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "iot"}
            onClick={() => {
              setMode("iot");
              setErrorMsg(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              mode === "iot"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Anomali IoT</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                mode === "iot"
                  ? "bg-orange-100 text-orange-800"
                  : "bg-slate-200 text-slate-600"
              }`}
            >
              {data.iotUnits.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === "report"}
            onClick={() => {
              setMode("report");
              setErrorMsg(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              mode === "report"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Laporan User</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                mode === "report"
                  ? "bg-blue-100 text-blue-800"
                  : "bg-slate-200 text-slate-600"
              }`}
            >
              {data.reportUnits.length}
            </span>
          </button>
        </div>

        {/* Pemilih Blok -> Nomor Unit sesuai mode */}
        {activeUnits.length > 0 ? (
          <div className="grid grid-cols-2 gap-2.5 mb-3">
            <div>
              <label
                htmlFor="ai-insight-cluster-select"
                className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1"
              >
                Pilih Blok
              </label>
              <select
                id="ai-insight-cluster-select"
                value={selectedClusterName}
                onChange={(e) => handleClusterChange(e.target.value)}
                className="w-full py-1.5 px-2.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 text-slate-800 cursor-pointer"
              >
                {clusters.map((group) => (
                  <option key={group.clusterName} value={group.clusterName}>
                    {group.clusterName} ({group.units.length})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ai-insight-unit-select"
                className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1"
              >
                {mode === "iot" ? "Nomor Unit (IoT)" : "Nomor Unit (Lapor)"}
              </label>
              <select
                id="ai-insight-unit-select"
                value={selectedUnit?.id || ""}
                onChange={(e) => {
                  setActiveSelectedUnitId(e.target.value);
                  setErrorMsg(null);
                }}
                className="w-full py-1.5 px-2.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 text-slate-800 cursor-pointer"
              >
                {unitsInSelectedCluster.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.blockCode}
                    {mode === "report"
                      ? ` (${unit.activeReportsCount} laporan)`
                      : ` — ${unit.houseType}`}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="mb-3 p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center">
            {mode === "iot" ? (
              <>
                <Cpu
                  className="w-5 h-5 text-slate-400 mx-auto mb-1.5"
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-slate-700">
                  Belum ada unit dengan sensor IoT
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Daftarkan unit dengan sensor aktif di menu Unit &amp; QR Code agar muncul di sini.
                </p>
              </>
            ) : (
              <>
                <ClipboardList
                  className="w-5 h-5 text-slate-400 mx-auto mb-1.5"
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-slate-700">
                  Tidak ada laporan kerusakan aktif
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Unit dengan laporan berstatus Menunggu atau Diproses akan otomatis muncul di sini.
                </p>
              </>
            )}
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mb-3 p-2 text-xs bg-red-50 text-red-700 border border-red-200 rounded-lg"
          >
            {errorMsg}
          </div>
        )}

        {/* Badge Konteks & Kotak Saran AI */}
        {selectedUnit && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${sourceBadge.className}`}
              >
                {sourceBadge.label}
              </span>

              {mode === "report" && selectedUnit.latestReportSummary && (
                <>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      selectedUnit.latestReportSummary.serviceType === "WARRANTY"
                        ? "bg-sky-50 text-sky-700 border-sky-200"
                        : "bg-purple-50 text-purple-700 border-purple-200"
                    }`}
                  >
                    {selectedUnit.latestReportSummary.serviceType === "WARRANTY"
                      ? "Garansi"
                      : "Home Care"}
                  </span>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 truncate max-w-full">
                    {selectedUnit.latestReportSummary.categoryLabel}:{" "}
                    {selectedUnit.latestReportSummary.subIssues}
                  </span>
                </>
              )}
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-700 leading-relaxed font-normal">
              {latestInsight?.developerAdvice ||
                (mode === "iot"
                  ? `Belum ada saran AI dari sensor IoT untuk Unit ${selectedUnit.blockCode}. Saran otomatis muncul saat terdeteksi anomali sensor.`
                  : `Belum ada saran AI khusus laporan untuk Unit ${selectedUnit.blockCode}. Saran otomatis dibuat saat ada laporan kerusakan baru yang masuk.`)}
            </div>
          </div>
        )}
      </div>

      {/* Footer & Action */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
        <span className="text-[10px] text-slate-400">
          Pembaruan: {formatInsightTime(latestInsight?.createdAt)}
        </span>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 active:bg-slate-100 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2
                className="w-3.5 h-3.5 animate-spin text-slate-600"
                aria-hidden="true"
              />
              <span>Memuat...</span>
            </>
          ) : (
            <>
              <RefreshCw
                className="w-3.5 h-3.5 text-slate-600"
                aria-hidden="true"
              />
              <span>Refresh</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
