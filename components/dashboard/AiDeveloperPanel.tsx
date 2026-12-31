"use client";

import React, { useMemo, useState } from "react";
import { RefreshCw, Loader2 } from "lucide-react";
import BlockPlate from "@/components/ui/BlockPlate";
import { parseSubIssues } from "@/lib/sub-issues";
import type {
  OverviewAiInsightsPayload,
  OverviewAiUnitItem,
} from "@/lib/ai";

type AiSourceMode = "iot" | "report";

interface AiDeveloperPanelProps {
  initialData: OverviewAiInsightsPayload;
}

function formatInsightTime(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getSourceLabel(
  mode: AiSourceMode,
  triggerSource: string | undefined
): string {
  if (mode === "report") return "Dari laporan penghuni";
  if (triggerSource === "AUTO_ANOMALY") return "Dari peringatan sensor";
  if (triggerSource === "MANUAL") return "Dari analisis manual";
  return "Dari pemantauan sensor";
}

const SELECT_CLASS =
  "w-full h-11 px-3 text-base bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 text-slate-900 cursor-pointer";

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
  const riskColor =
    riskScore === null
      ? "text-slate-900"
      : riskScore >= 60
      ? "text-red-700"
      : riskScore >= 35
      ? "text-amber-700"
      : "text-emerald-700";

  const reportSummary =
    mode === "report" ? selectedUnit?.latestReportSummary ?? null : null;

  const modes = [
    { key: "iot" as const, label: "Sensor", count: data.iotUnits.length },
    { key: "report" as const, label: "Laporan", count: data.reportUnits.length },
  ];

  return (
    <div className="flex flex-col h-full justify-between">
      <div>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-medium text-slate-900">
            Saran perawatan
          </h2>
          {selectedUnit && <BlockPlate code={selectedUnit.blockCode} />}
        </div>

        {/* Sumber saran: sensor atau laporan penghuni */}
        <div
          role="group"
          aria-label="Sumber saran perawatan"
          className="mt-4 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl"
        >
          {modes.map(({ key, label, count }) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => {
                setMode(key);
                setErrorMsg(null);
              }}
              className={`h-10 rounded-lg text-ui transition-colors cursor-pointer ${
                mode === key
                  ? "bg-white text-slate-900 font-medium"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {label} ({count})
            </button>
          ))}
        </div>

        {/* Pilih blok, lalu rumah */}
        {activeUnits.length > 0 ? (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ai-insight-cluster-select"
                className="block mb-1 text-ui text-slate-600"
              >
                Blok
              </label>
              <select
                id="ai-insight-cluster-select"
                value={selectedClusterName}
                onChange={(e) => handleClusterChange(e.target.value)}
                className={SELECT_CLASS}
              >
                {clusters.map((group) => (
                  <option key={group.clusterName} value={group.clusterName}>
                    {group.clusterName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ai-insight-unit-select"
                className="block mb-1 text-ui text-slate-600"
              >
                Rumah
              </label>
              <select
                id="ai-insight-unit-select"
                value={selectedUnit?.id || ""}
                onChange={(e) => {
                  setActiveSelectedUnitId(e.target.value);
                  setErrorMsg(null);
                }}
                className={SELECT_CLASS}
              >
                {unitsInSelectedCluster.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.blockCode}
                    {mode === "report" && ` (${unit.activeReportsCount})`}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="mt-6">
            <p className="text-base text-slate-900">
              {mode === "iot"
                ? "Belum ada rumah dengan sensor"
                : "Tidak ada laporan yang sedang berjalan"}
            </p>
            <p className="mt-1 text-ui text-slate-500">
              {mode === "iot"
                ? "Aktifkan sensor di halaman Unit dan stiker QR agar rumahnya muncul di sini"
                : "Rumah dengan laporan Menunggu atau Diproses akan muncul di sini"}
            </p>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 p-3 text-ui bg-red-50 text-red-700 border border-red-200 rounded-lg"
          >
            {errorMsg}
          </div>
        )}

        {selectedUnit && (
          <>
            {riskScore !== null && (
              <p className="mt-6 text-ui text-slate-600">
                Risiko kerusakan
                <span
                  className={`block mt-1 text-3xl font-medium leading-none tabular-nums ${riskColor}`}
                >
                  {riskScore}
                  <span className="text-ui font-normal text-slate-500">
                    {" "}
                    dari 100
                  </span>
                </span>
              </p>
            )}

            {reportSummary && (
              <p className="mt-4 text-ui text-slate-600">
                {reportSummary.categoryLabel}:{" "}
                {parseSubIssues(reportSummary.subIssues).join(", ")} (
                {reportSummary.serviceType === "WARRANTY"
                  ? "garansi"
                  : "home care"}
                )
              </p>
            )}

            <p className="mt-4 text-base text-slate-700 leading-relaxed">
              {latestInsight?.developerAdvice ||
                (mode === "iot"
                  ? "Belum ada saran untuk rumah ini. Saran dibuat otomatis saat sensor mendeteksi masalah."
                  : "Belum ada saran untuk rumah ini. Saran dibuat otomatis saat ada laporan baru.")}
            </p>
          </>
        )}
      </div>

      <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col items-start gap-3">
        {latestInsight && (
          <span className="text-xs text-slate-500">
            {getSourceLabel(mode, latestInsight.triggerSource)},{" "}
            {formatInsightTime(latestInsight.createdAt)}
          </span>
        )}

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="w-full justify-center inline-flex items-center gap-2 px-3 h-11 text-ui font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="w-4 h-4 text-slate-600" aria-hidden="true" />
          )}
          <span>{loading ? "Memuat..." : "Muat ulang"}</span>
        </button>
      </div>
    </div>
  );
}
