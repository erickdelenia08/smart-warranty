"use client";

import React, { useState } from "react";
import useSWR from "swr";
import DeviceHeaderControls, { IotDeviceItem } from "./DeviceHeaderControls";
import SensorMetricCards, { SensorLogItem } from "./SensorMetricCards";
import SensorLineChart from "./SensorLineChart";
import AiDualOutputPanel, { AiInsightItem } from "./AiDualOutputPanel";
import { Loader2, AlertCircle } from "lucide-react";

interface UnitOption {
  id: string;
  blockCode: string;
  cluster: string;
}

interface IotLiveResponse {
  devices: IotDeviceItem[];
  selectedDevice: IotDeviceItem | null;
  recentLogs: SensorLogItem[];
  latestAiInsight: AiInsightItem | null;
}

interface IotMonitoringDashboardProps {
  availableUnits: UnitOption[];
  initialSelectedDeviceId?: string;
}

const fetcher = (url: string) => fetch(url).then((res) => res.json());

export default function IotMonitoringDashboard({
  availableUnits,
  initialSelectedDeviceId,
}: IotMonitoringDashboardProps) {
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
    initialSelectedDeviceId || ""
  );

  const endpoint = selectedDeviceId
    ? `/api/iot/live?deviceId=${selectedDeviceId}`
    : `/api/iot/live`;

  // SWR Polling setiap 3000ms (3 detik)
  const { data, error, isLoading, mutate } = useSWR<IotLiveResponse>(
    endpoint,
    fetcher,
    {
      refreshInterval: 3000,
      revalidateOnFocus: true,
    }
  );

  const devices = data?.devices || [];
  const selectedDevice = data?.selectedDevice || null;
  const recentLogs = data?.recentLogs || [];
  const latestAiInsight = data?.latestAiInsight || null;

  // Log paling mutakhir adalah elemen terakhir dari recentLogs (karena kronologis)
  const latestLog =
    recentLogs.length > 0 ? recentLogs[recentLogs.length - 1] : null;

  return (
    <div className="space-y-6">
      {/* 1. Header & Kontrol Perangkat */}
      <DeviceHeaderControls
        devices={devices}
        selectedDevice={selectedDevice}
        onSelectDevice={(id) => setSelectedDeviceId(id)}
        availableUnits={availableUnits}
        onDeviceUpdated={() => mutate()}
        onSimulationTriggered={() => mutate()}
      />

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Gagal memuat telemetri real-time. Memeriksa koneksi...</span>
        </div>
      )}

      {isLoading && !data && (
        <div className="p-12 text-center text-slate-400 bg-white rounded-xl border border-slate-200 flex flex-col items-center justify-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-slate-500" />
          <span className="text-xs">Menghubungkan ke aliran telemetri IoT...</span>
        </div>
      )}

      {/* 2. Tiga Kartu Metrik Sensor Real-Time */}
      <SensorMetricCards latestLog={latestLog} />

      {/* 3. Visualisasi Tren Grafik Garis 20 Data Terakhir */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Grafik Tren Telemetri Real-Time (20 Log Terakhir)
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Pantau fluktuasi Kelembapan (%), Intensitas Cahaya (Lux), dan Konsentrasi Gas (PPM)
            </p>
          </div>
          <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
            Polling 3s
          </span>
        </div>

        <SensorLineChart logs={recentLogs} />
      </div>

      {/* 4. Panel Dual-Output AI (Developer vs Warga) */}
      <AiDualOutputPanel
        insight={latestAiInsight}
        unitId={selectedDevice?.unitId || null}
        unitBlockCode={selectedDevice?.unit?.blockCode}
        onReanalyzed={() => mutate()}
      />
    </div>
  );
}
