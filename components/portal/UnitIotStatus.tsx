"use client";

import React from "react";
import { AlertLevel } from "@/generated/prisma/enums";
import {
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Droplet,
  Sun,
  Wind,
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

function getHumidityInfo(humidity: number): {
  label: string;
  hint: string;
  color: string;
} {
  if (humidity > 75) {
    return {
      label: "Terlalu Lembap",
      hint: "Sebaiknya buka jendela",
      color: "text-amber-700",
    };
  }
  if (humidity < 40) {
    return {
      label: "Agak Kering",
      hint: "Udara sedikit kering",
      color: "text-amber-700",
    };
  }
  return {
    label: "Nyaman",
    hint: "Kelembapan normal",
    color: "text-emerald-700",
  };
}

function getLightInfo(lightLux: number): {
  label: string;
  hint: string;
  color: string;
} {
  if (lightLux >= 250) {
    return {
      label: "Terang",
      hint: "Cahaya ruangan baik",
      color: "text-amber-700",
    };
  }
  if (lightLux >= 60) {
    return {
      label: "Cukup",
      hint: "Pencahayaan sedang",
      color: "text-slate-800",
    };
  }
  return {
    label: "Redup",
    hint: "Ruangan sedang gelap",
    color: "text-slate-600",
  };
}

function getAirInfo(gasLevel: number): {
  label: string;
  hint: string;
  color: string;
} {
  if (gasLevel > 600) {
    return {
      label: "Bahaya",
      hint: "Segera buka pintu & jendela",
      color: "text-red-700",
    };
  }
  if (gasLevel > 400) {
    return {
      label: "Waspada",
      hint: "Terdeteksi asap / bau gas",
      color: "text-amber-700",
    };
  }
  return {
    label: "Aman",
    hint: "Udara bersih & aman",
    color: "text-emerald-700",
  };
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
          Pemantau Rumah Belum Mengirim Kabar
        </h2>
        <p className="text-sm text-slate-600 mt-1.5 max-w-sm mx-auto leading-relaxed">
          Alat pemantau sudah terpasang, namun data terbaru belum masuk.
          Pastikan alat di rumah dalam keadaan menyala.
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
      desc: "Suhu, kelembapan, dan udara di dalam rumah dalam keadaan nyaman.",
      Icon: CheckCircle2,
    },
    WARNING: {
      border: "border-amber-200",
      bg: "bg-amber-50",
      text: "text-amber-950",
      label: "Perlu Perhatian",
      desc: "Ruangan terasa lebih lembap atau hangat dari biasanya.",
      Icon: AlertTriangle,
    },
    DANGER: {
      border: "border-red-200",
      bg: "bg-red-50",
      text: "text-red-950",
      label: "Peringatan Bahaya",
      desc: "Terdeteksi asap atau gas berlebih. Segera buka pintu dan jendela.",
      Icon: AlertOctagon,
    },
  }[alertLevel] || {
    border: "border-emerald-200",
    bg: "bg-emerald-50",
    text: "text-emerald-950",
    label: "Kondisi Rumah Aman",
    desc: "Kondisi di dalam rumah terpantau nyaman.",
    Icon: CheckCircle2,
  };

  const StatusIcon = alertStyles.Icon;

  const humidityInfo = getHumidityInfo(latestSensorLog.humidity);
  const lightInfo = getLightInfo(latestSensorLog.lightLux);
  const airInfo = getAirInfo(latestSensorLog.gasLevel);

  return (
    <div className="space-y-4">
      {/* 1. Ringkasan Kondisi Rumah + Suhu */}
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

          <div className="shrink-0 text-right bg-white/85 px-3 py-2 rounded-xl border border-slate-200/70">
            <span className="flex items-center justify-end gap-1 text-xs font-semibold text-slate-600">
              <Thermometer className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
              <span>Suhu</span>
            </span>
            <span className="text-lg font-extrabold text-slate-900">
              {latestSensorLog.temperature.toFixed(0)}°C
            </span>
          </div>
        </div>
      </div>

      {/* 2. Tiga Kartu Ringkas Tanpa Istilah Teknis */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Kelembapan */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex sm:flex-col justify-between items-center sm:items-stretch gap-2">
          <div className="flex items-center gap-2 text-slate-700">
            <Droplet
              className="w-4 h-4 text-blue-500 shrink-0"
              aria-hidden="true"
            />
            <span className="text-sm font-semibold">Kelembapan</span>
          </div>
          <div className="text-right sm:text-left">
            <div className={`text-lg font-extrabold leading-snug ${humidityInfo.color}`}>
              {humidityInfo.label} ({latestSensorLog.humidity.toFixed(0)}%)
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{humidityInfo.hint}</p>
          </div>
        </div>

        {/* Pencahayaan */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex sm:flex-col justify-between items-center sm:items-stretch gap-2">
          <div className="flex items-center gap-2 text-slate-700">
            <Sun
              className="w-4 h-4 text-amber-500 shrink-0"
              aria-hidden="true"
            />
            <span className="text-sm font-semibold">Cahaya</span>
          </div>
          <div className="text-right sm:text-left">
            <div className={`text-lg font-extrabold leading-snug ${lightInfo.color}`}>
              {lightInfo.label}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{lightInfo.hint}</p>
          </div>
        </div>

        {/* Kualitas Udara */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex sm:flex-col justify-between items-center sm:items-stretch gap-2">
          <div className="flex items-center gap-2 text-slate-700">
            <Wind
              className="w-4 h-4 text-emerald-600 shrink-0"
              aria-hidden="true"
            />
            <span className="text-sm font-semibold">Udara</span>
          </div>
          <div className="text-right sm:text-left">
            <div className={`text-lg font-extrabold leading-snug ${airInfo.color}`}>
              {airInfo.label}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{airInfo.hint}</p>
          </div>
        </div>
      </div>

      {/* Waktu Pembaruan */}
      <div className="flex items-center justify-end gap-1.5 px-1 text-xs text-slate-500">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Diperbarui {formatRelativeTime(latestSensorLog.createdAt)}</span>
      </div>

      {/* 3. Saran Perawatan Rumah */}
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
            "Kondisi di dalam rumah saat ini nyaman. Buka jendela setiap pagi agar udara tetap segar."}
        </p>

        {latestAiInsight && (
          <div className="mt-3 pt-2.5 text-xs text-slate-500 text-right border-t border-slate-100">
            Diperbarui {formatRelativeTime(latestAiInsight.createdAt)}
          </div>
        )}
      </div>
    </div>
  );
}
