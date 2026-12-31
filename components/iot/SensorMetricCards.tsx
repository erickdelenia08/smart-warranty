"use client";

import React from "react";
import { AlertLevel } from "@/generated/prisma/enums";
import { Droplets, Thermometer, Sun, Flame, Clock } from "lucide-react";

export interface SensorLogItem {
  id: string;
  deviceId: string;
  unitId: string;
  temperature: number;
  humidity: number;
  lightLux: number;
  gasLevel: number;
  alertLevel: AlertLevel | string;
  createdAt: string | Date;
}

interface SensorMetricCardsProps {
  latestLog: SensorLogItem | null;
}

export default function SensorMetricCards({ latestLog }: SensorMetricCardsProps) {
  if (!latestLog) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="bg-white p-5 rounded-xl border border-slate-200 text-center text-slate-400 text-ui"
          >
            Belum ada data sensor
          </div>
        ))}
      </div>
    );
  }

  const alertLevel = latestLog.alertLevel as AlertLevel;

  // Kartu hanya berwarna saat ada yang perlu diperhatikan
  const borderClass =
    {
      NORMAL: "border-slate-200 bg-white",
      WARNING: "border-amber-600 bg-white",
      DANGER: "border-red-600 bg-white",
    }[alertLevel] || "border-slate-200 bg-white";

  const badgeConfig = {
    NORMAL: {
      label: "Normal",
      className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    },
    WARNING: {
      label: "Waspada",
      className: "bg-amber-50 text-amber-800 border-amber-200",
    },
    DANGER: {
      label: "Bahaya",
      className: "bg-red-50 text-red-800 border-red-200",
    },
  }[alertLevel] || {
    label: "Normal",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  };

  const formattedTime = new Date(latestLog.createdAt).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {/* Kartu 1: Kelembapan & Suhu */}
      <div
        className={`p-5 rounded-xl border transition-colors flex flex-col justify-between ${borderClass}`}
      >
        <div className="flex items-center justify-between text-slate-500 mb-2">
          <span className="text-ui text-slate-600 flex items-center gap-2">
            <Droplets className="w-4 h-4" />
            <span>Kelembapan dan suhu</span>
          </span>
          <span
            className={`text-xs font-medium px-2 py-0.5 rounded-full border ${badgeConfig.className}`}
          >
            {badgeConfig.label}
          </span>
        </div>

        <div className="my-1">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-medium text-slate-900 leading-none tabular-nums">
              {latestLog.humidity.toFixed(1)}
            </span>
            <span className="text-sm font-medium text-slate-500">% RH</span>
          </div>

          <div className="mt-3 flex items-center gap-2 text-ui text-slate-600 font-medium">
            <Thermometer className="w-4 h-4" />
            <span>
              Suhu ruang <strong>{latestLog.temperature.toFixed(1)}°C</strong>
            </span>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
          <span>Waspada di atas 75% atau 34°C</span>
          <span className="flex items-center gap-1">
            <Clock className="w-4 h-4" />
            {formattedTime}
          </span>
        </div>
      </div>

      {/* Kartu 2: Intensitas Cahaya */}
      <div
        className={`p-5 rounded-xl border transition-colors flex flex-col justify-between ${borderClass}`}
      >
        <div className="flex items-center justify-between text-slate-500 mb-2">
          <span className="text-ui text-slate-600 flex items-center gap-2">
            <Sun className="w-4 h-4" />
            <span>Cahaya</span>
          </span>
          <span className="text-xs text-slate-500">Sensor LDR</span>
        </div>

        <div className="my-1">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-medium text-slate-900 leading-none tabular-nums">
              {latestLog.lightLux.toFixed(0)}
            </span>
            <span className="text-sm font-medium text-slate-500">lux</span>
          </div>
          <p className="mt-2 text-ui text-slate-500 font-medium">
            {latestLog.lightLux > 300
              ? "Terang, siang hari atau lampu menyala"
              : latestLog.lightLux > 50
              ? "Redup"
              : "Gelap"}
          </p>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
          <span>Tanda ruangan sedang dipakai</span>
          <span className="flex items-center gap-1">
            <Clock className="w-4 h-4" />
            {formattedTime}
          </span>
        </div>
      </div>

      {/* Kartu 3: Kadar Gas (PPM) */}
      <div
        className={`p-5 rounded-xl border transition-colors flex flex-col justify-between ${borderClass}`}
      >
        <div className="flex items-center justify-between text-slate-500 mb-2">
          <span className="text-ui text-slate-600 flex items-center gap-2">
            <Flame className="w-4 h-4" />
            <span>Gas</span>
          </span>
          <span
            className={`text-xs font-medium px-2 py-0.5 rounded-full border ${
              latestLog.gasLevel > 600
                ? "bg-red-50 text-red-700 border-red-200"
                : latestLog.gasLevel >= 400
                ? "bg-amber-50 text-amber-700 border-amber-200"
                : "text-slate-500 border-transparent px-0"
            }`}
          >
            Sensor MQ-2
          </span>
        </div>

        <div className="my-1">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-medium text-slate-900 leading-none tabular-nums">
              {latestLog.gasLevel.toFixed(0)}
            </span>
            <span className="text-sm font-medium text-slate-500">ppm</span>
          </div>
          <p className="mt-2 text-ui text-slate-500 font-medium">
            {latestLog.gasLevel > 600
              ? "Bahaya: gas melewati batas kritis"
              : latestLog.gasLevel >= 400
              ? "Waspada: uap atau asap meningkat"
              : "Udara normal"}
          </p>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
          <span>Waspada dari 400, bahaya di atas 600 ppm</span>
          <span className="flex items-center gap-1">
            <Clock className="w-4 h-4" />
            {formattedTime}
          </span>
        </div>
      </div>
    </div>
  );
}
