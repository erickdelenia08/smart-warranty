"use client";

import React from "react";
import { AlertLevel } from "@/generated/prisma/enums";
import {
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Droplet,
  Sun,
  Flame,
  Clock,
  Sparkles,
  Activity,
  Thermometer,
} from "lucide-react";

interface SensorLogData {
  id?: string;
  temperature: number;
  humidity: number;
  lightLux: number;
  gasLevel: number;
  alertLevel: AlertLevel | string;
  createdAt: string | Date;
}

interface AiInsightData {
  riskScore: number;
  residentAdvice: string;
  createdAt: string | Date;
}

interface UnitIotStatusProps {
  latestSensorLog: SensorLogData | null;
  latestAiInsight: AiInsightData | null;
}

function formatRelativeTime(dateInput: string | Date): string {
  const date = new Date(dateInput);
  const now = new Date();
  const diffMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));

  if (diffMinutes < 1) return "Baru saja";
  if (diffMinutes < 60) return `${diffMinutes} menit lalu`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getHumidityLabel(humidity: number): { label: string; color: string } {
  if (humidity > 75) {
    return { label: "Terlalu Lembap", color: "text-amber-700" };
  }
  if (humidity < 40) {
    return { label: "Agak Kering", color: "text-amber-700" };
  }
  return { label: "Nyaman", color: "text-emerald-700" };
}

function getLightLabel(lightLux: number): { label: string; color: string } {
  if (lightLux >= 250) {
    return { label: "Terang", color: "text-amber-700" };
  }
  if (lightLux >= 60) {
    return { label: "Cukup", color: "text-slate-700" };
  }
  return { label: "Redup / Gelap", color: "text-slate-600" };
}

function getGasLabel(gasLevel: number): { label: string; color: string } {
  if (gasLevel > 600) {
    return { label: "Bahaya", color: "text-red-700" };
  }
  if (gasLevel > 400) {
    return { label: "Waspada", color: "text-amber-700" };
  }
  return { label: "Aman", color: "text-emerald-700" };
}

export default function UnitIotStatus({
  latestSensorLog,
  latestAiInsight,
}: UnitIotStatusProps) {
  if (!latestSensorLog) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center shadow-xs">
        <Activity
          className="w-9 h-9 text-slate-300 mx-auto mb-3 animate-pulse"
          aria-hidden="true"
        />
        <h2 className="text-base font-bold text-slate-900">
          Sensor Rumah Belum Mengirim Data
        </h2>
        <p className="text-sm text-slate-600 mt-1.5 max-w-sm mx-auto leading-relaxed">
          Alat pemantau sudah terpasang, namun data terbaru belum masuk.
          Pastikan alat sensor di rumah dalam keadaan menyala.
        </p>
      </div>
    );
  }

  const alertLevel = latestSensorLog.alertLevel as AlertLevel;

  const alertStyles = {
    NORMAL: {
      border: "border-emerald-200",
      bg: "bg-emerald-50",
      text: "text-emerald-950",
      label: "Kondisi Rumah Aman",
      desc: "Suhu, kelembapan, dan udara di dalam rumah berada dalam batas nyaman.",
      Icon: CheckCircle2,
    },
    WARNING: {
      border: "border-amber-200",
      bg: "bg-amber-50",
      text: "text-amber-950",
      label: "Perlu Perhatian",
      desc: "Kelembapan atau suhu ruangan sedang lebih tinggi dari biasanya.",
      Icon: AlertTriangle,
    },
    DANGER: {
      border: "border-red-200",
      bg: "bg-red-50",
      text: "text-red-950",
      label: "Peringatan Bahaya",
      desc: "Terdeteksi asap atau gas berlebih. Segera buka pintu dan jendela rumah.",
      Icon: AlertOctagon,
    },
  }[alertLevel] || {
    border: "border-emerald-200",
    bg: "bg-emerald-50",
    text: "text-emerald-950",
    label: "Kondisi Rumah Aman",
    desc: "Kondisi lingkungan rumah terpantau stabil.",
    Icon: CheckCircle2,
  };

  const StatusIcon = alertStyles.Icon;

  const healthScore = Math.max(
    0,
    100 -
      (latestAiInsight?.riskScore ??
        (alertLevel === "DANGER" ? 65 : alertLevel === "WARNING" ? 35 : 10))
  );

  const humidityMeta = getHumidityLabel(latestSensorLog.humidity);
  const lightMeta = getLightLabel(latestSensorLog.lightLux);
  const gasMeta = getGasLabel(latestSensorLog.gasLevel);

  return (
    <div className="space-y-4">
      {/* 1. Banner Status Lingkungan + Skor Kesehatan */}
      <div
        className={`p-4 sm:p-5 rounded-2xl border ${alertStyles.border} ${alertStyles.bg} shadow-2xs`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <StatusIcon
              className={`w-6 h-6 shrink-0 mt-0.5 ${alertStyles.text}`}
              aria-hidden="true"
            />
            <div>
              <h2 className={`text-base font-bold ${alertStyles.text}`}>
                {alertStyles.label}
              </h2>
              <p className="text-sm text-slate-700 mt-1 leading-relaxed">
                {alertStyles.desc}
              </p>
            </div>
          </div>

          <div className="shrink-0 text-right bg-white/80 px-3 py-2 rounded-xl border border-slate-200/70">
            <span className="block text-xs font-semibold text-slate-600">
              Skor Rumah
            </span>
            <span className="text-lg font-extrabold text-slate-900">
              {healthScore}
              <span className="text-xs font-medium text-slate-500">/100</span>
            </span>
          </div>
        </div>
      </div>

      {/* 2. Tiga Kartu Kondisi (Bahasa Sehari-hari + Info Angka Ringkas) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Kelembapan */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex sm:flex-col justify-between items-center sm:items-stretch gap-2">
          <div className="flex items-center justify-between gap-2 text-slate-600">
            <span className="text-sm font-semibold text-slate-700">
              Kelembapan
            </span>
            <Droplet
              className="w-4 h-4 text-blue-500 shrink-0"
              aria-hidden="true"
            />
          </div>
          <div className="text-right sm:text-left">
            <div className="text-xl font-extrabold text-slate-900 leading-tight">
              {latestSensorLog.humidity.toFixed(0)}%
            </div>
            <p className={`text-sm font-semibold mt-0.5 ${humidityMeta.color}`}>
              {humidityMeta.label}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Ideal 45% – 65%</p>
          </div>
        </div>

        {/* Pencahayaan */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex sm:flex-col justify-between items-center sm:items-stretch gap-2">
          <div className="flex items-center justify-between gap-2 text-slate-600">
            <span className="text-sm font-semibold text-slate-700">Cahaya</span>
            <Sun
              className="w-4 h-4 text-amber-500 shrink-0"
              aria-hidden="true"
            />
          </div>
          <div className="text-right sm:text-left">
            <div
              className={`text-xl font-extrabold leading-tight ${lightMeta.color}`}
            >
              {lightMeta.label}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Intensitas {latestSensorLog.lightLux.toFixed(0)} Lux
            </p>
          </div>
        </div>

        {/* Udara & Gas */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex sm:flex-col justify-between items-center sm:items-stretch gap-2">
          <div className="flex items-center justify-between gap-2 text-slate-600">
            <span className="text-sm font-semibold text-slate-700">
              Udara / Gas
            </span>
            <Flame
              className="w-4 h-4 text-rose-500 shrink-0"
              aria-hidden="true"
            />
          </div>
          <div className="text-right sm:text-left">
            <div
              className={`text-xl font-extrabold leading-tight ${gasMeta.color}`}
            >
              {gasMeta.label}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Kadar {latestSensorLog.gasLevel.toFixed(0)} (aman &lt; 400)
            </p>
          </div>
        </div>
      </div>

      {/* Info Suhu Ruangan & Waktu Pembaruan */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-slate-600">
        <div className="flex items-center gap-1.5">
          <Thermometer
            className="w-4 h-4 text-slate-500 shrink-0"
            aria-hidden="true"
          />
          <span>
            Suhu Ruangan:{" "}
            <strong className="text-slate-900">
              {latestSensorLog.temperature.toFixed(1)}°C
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Diperbarui {formatRelativeTime(latestSensorLog.createdAt)}</span>
        </div>
      </div>

      {/* 3. Kotak Sorotan Saran Perawatan */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
        <div className="flex items-center gap-2.5 mb-2.5 pb-2.5 border-b border-slate-100">
          <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Saran Perawatan Rumah
          </h3>
        </div>

        <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
          {latestAiInsight?.residentAdvice ||
            "Sirkulasi udara dan kondisi ruangan saat ini stabil. Buka jendela setiap pagi agar udara di dalam rumah tetap segar."}
        </p>

        {latestAiInsight && (
          <div className="mt-3 pt-2.5 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
            <span>Rekomendasi otomatis dari pantauan rumah</span>
            <span>{formatRelativeTime(latestAiInsight.createdAt)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
