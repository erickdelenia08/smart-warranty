"use client";

import React from "react";
import { AlertLevel } from "@/generated/prisma/enums";
import { CheckCircle2, AlertTriangle, AlertOctagon } from "lucide-react";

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
      label: "Terlalu lembap",
      hint: "Sebaiknya buka jendela",
      color: "text-amber-700",
    };
  }
  if (humidity < 40) {
    return {
      label: "Agak kering",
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
      hint: "Segera buka pintu dan jendela",
      color: "text-red-700",
    };
  }
  if (gasLevel > 400) {
    return {
      label: "Waspada",
      hint: "Terdeteksi asap atau bau gas",
      color: "text-amber-700",
    };
  }
  return {
    label: "Aman",
    hint: "Udara bersih",
    color: "text-emerald-700",
  };
}

export default function UnitIotStatus({
  latestSensorLog,
  latestAiInsight,
}: UnitIotStatusProps) {
  if (!latestSensorLog) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h2 className="text-lg font-medium text-slate-900">
          Belum ada data sensor
        </h2>
        <p className="mt-1 text-base text-slate-600 leading-relaxed">
          Alat sudah terpasang, tetapi datanya belum masuk. Pastikan alat di
          rumah menyala.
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
      label: "Kondisi rumah aman",
      desc: "Suhu, kelembapan, dan udara di dalam rumah dalam keadaan nyaman.",
      Icon: CheckCircle2,
    },
    WARNING: {
      border: "border-amber-200",
      bg: "bg-amber-50",
      text: "text-amber-950",
      label: "Perlu perhatian",
      desc: "Ruangan terasa lebih lembap atau hangat dari biasanya.",
      Icon: AlertTriangle,
    },
    DANGER: {
      border: "border-red-200",
      bg: "bg-red-50",
      text: "text-red-950",
      label: "Bahaya",
      desc: "Terdeteksi asap atau gas berlebih. Segera buka pintu dan jendela.",
      Icon: AlertOctagon,
    },
  }[alertLevel] || {
    border: "border-emerald-200",
    bg: "bg-emerald-50",
    text: "text-emerald-950",
    label: "Kondisi rumah aman",
    desc: "Kondisi di dalam rumah terpantau nyaman.",
    Icon: CheckCircle2,
  };

  const StatusIcon = alertStyles.Icon;

  const humidityInfo = getHumidityInfo(latestSensorLog.humidity);
  const lightInfo = getLightInfo(latestSensorLog.lightLux);
  const airInfo = getAirInfo(latestSensorLog.gasLevel);

  const readings = [
    {
      label: "Suhu",
      value: `${latestSensorLog.temperature.toFixed(0)}°C`,
      hint: null,
      color: "text-slate-900",
    },
    {
      label: "Kelembapan",
      value: `${humidityInfo.label}, ${latestSensorLog.humidity.toFixed(0)}%`,
      hint: humidityInfo.hint,
      color: humidityInfo.color,
    },
    {
      label: "Cahaya",
      value: lightInfo.label,
      hint: lightInfo.hint,
      color: lightInfo.color,
    },
    {
      label: "Udara",
      value: airInfo.label,
      hint: airInfo.hint,
      color: airInfo.color,
    },
  ];

  return (
    <div className="space-y-4">
      {/* 1. Kesimpulan kondisi rumah */}
      <div
        className={`p-5 rounded-2xl border flex items-start gap-3 ${alertStyles.border} ${alertStyles.bg} ${alertStyles.text}`}
      >
        <StatusIcon className="w-6 h-6 shrink-0" aria-hidden="true" />
        <div>
          <h2 className="text-lg font-medium leading-6">{alertStyles.label}</h2>
          <p className="mt-1 text-base leading-relaxed">{alertStyles.desc}</p>
        </div>
      </div>

      {/* 2. Hasil baca sensor, tanpa istilah teknis */}
      <div className="bg-white rounded-2xl border border-slate-200 px-5">
        <dl className="divide-y divide-slate-200">
          {readings.map((reading) => (
            <div
              key={reading.label}
              className="flex items-baseline justify-between gap-4 py-4"
            >
              <dt className="text-base text-slate-600">{reading.label}</dt>
              <dd className="text-right">
                <span
                  className={`block text-lg font-medium leading-6 tabular-nums ${reading.color}`}
                >
                  {reading.value}
                </span>
                {reading.hint && (
                  <span className="block mt-1 text-sm text-slate-500">
                    {reading.hint}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <p className="py-4 border-t border-slate-200 text-sm text-slate-500">
          Diperbarui {formatRelativeTime(latestSensorLog.createdAt)}
        </p>
      </div>

      {/* 3. Saran perawatan rumah */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h2 className="text-lg font-medium text-slate-900">Saran perawatan</h2>
        <p className="mt-2 text-base text-slate-700 leading-relaxed">
          {latestAiInsight?.residentAdvice ||
            "Kondisi di dalam rumah saat ini nyaman. Buka jendela setiap pagi agar udara tetap segar."}
        </p>
        {latestAiInsight && (
          <p className="mt-4 text-sm text-slate-500">
            Diperbarui {formatRelativeTime(latestAiInsight.createdAt)}
          </p>
        )}
      </div>
    </div>
  );
}
