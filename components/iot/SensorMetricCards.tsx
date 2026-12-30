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
            className="bg-white p-5 rounded-xl border border-slate-200 text-center text-slate-400 text-xs shadow-2xs"
          >
            Belum ada data sensor tercatat.
          </div>
        ))}
      </div>
    );
  }

  const alertLevel = latestLog.alertLevel as AlertLevel;

  // Border & styling dinamis sesuai alertLevel
  const borderClass = {
    NORMAL: "border-emerald-300 bg-white",
    WARNING: "border-amber-400 bg-amber-50/25",
    DANGER: "border-red-400 bg-red-50/25",
  }[alertLevel] || "border-slate-200 bg-white";

  const badgeConfig = {
    NORMAL: {
      label: "Normal",
      className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    },
    WARNING: {
      label: "Waspada",
      className: "bg-amber-50 text-amber-800 border-amber-200 animate-pulse",
    },
    DANGER: {
      label: "Bahaya",
      className: "bg-red-50 text-red-800 border-red-200 animate-pulse font-bold",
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
        className={`p-5 rounded-xl border-2 transition-all shadow-2xs flex flex-col justify-between ${borderClass}`}
      >
        <div className="flex items-center justify-between text-slate-500 mb-2">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Droplets className="w-4 h-4 text-blue-600" />
            <span>Kelembapan &amp; Suhu</span>
          </span>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeConfig.className}`}
          >
            {badgeConfig.label}
          </span>
        </div>

        <div className="my-1">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 leading-none">
              {latestLog.humidity.toFixed(1)}
            </span>
            <span className="text-sm font-semibold text-slate-500">% RH</span>
          </div>

          <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-600 font-medium">
            <Thermometer className="w-3.5 h-3.5 text-rose-500" />
            <span>
              Suhu Ruang: <strong>{latestLog.temperature.toFixed(1)}°C</strong>
            </span>
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
          <span>Ambang waspada: &gt; 75% atau &gt; 34°C</span>
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {formattedTime}
          </span>
        </div>
      </div>

      {/* Kartu 2: Intensitas Cahaya */}
      <div
        className={`p-5 rounded-xl border-2 transition-all shadow-2xs flex flex-col justify-between ${borderClass}`}
      >
        <div className="flex items-center justify-between text-slate-500 mb-2">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Sun className="w-4 h-4 text-amber-500" />
            <span>Intensitas Cahaya</span>
          </span>
          <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
            LDR Lux
          </span>
        </div>

        <div className="my-1">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 leading-none">
              {latestLog.lightLux.toFixed(0)}
            </span>
            <span className="text-sm font-semibold text-slate-500">Lux</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 font-medium">
            {latestLog.lightLux > 300
              ? "Pencahayaan terang (siang hari / lampu aktif)"
              : latestLog.lightLux > 50
              ? "Pencahayaan sedang / redup"
              : "Kondisi gelap / malam hari"}
          </p>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
          <span>Deteksi aktivitas ruangan</span>
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {formattedTime}
          </span>
        </div>
      </div>

      {/* Kartu 3: Kadar Gas (PPM) */}
      <div
        className={`p-5 rounded-xl border-2 transition-all shadow-2xs flex flex-col justify-between ${borderClass}`}
      >
        <div className="flex items-center justify-between text-slate-500 mb-2">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-rose-500" />
            <span>Konsentrasi Gas</span>
          </span>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
              latestLog.gasLevel > 600
                ? "bg-red-50 text-red-700 border-red-200 animate-pulse font-bold"
                : latestLog.gasLevel >= 400
                ? "bg-amber-50 text-amber-700 border-amber-200"
                : "bg-slate-100 text-slate-600 border-slate-200"
            }`}
          >
            MQ-2 Sensor
          </span>
        </div>

        <div className="my-1">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 leading-none">
              {latestLog.gasLevel.toFixed(0)}
            </span>
            <span className="text-sm font-semibold text-slate-500">PPM</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 font-medium">
            {latestLog.gasLevel > 600
              ? "BAHAYA: Konsentrasi gas melampaui batas kritis!"
              : latestLog.gasLevel >= 400
              ? "Waspada: Terdeteksi peningkatan uap / asap"
              : "Kondisi udara normal dan terkendali"}
          </p>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
          <span>Waspada: ≥ 400 • Kritis: &gt; 600 PPM</span>
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {formattedTime}
          </span>
        </div>
      </div>
    </div>
  );
}
