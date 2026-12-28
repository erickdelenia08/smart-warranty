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

export default function UnitIotStatus({
  latestSensorLog,
  latestAiInsight,
}: UnitIotStatusProps) {
  if (!latestSensorLog) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center shadow-xs">
        <Activity className="w-8 h-8 text-slate-300 mx-auto mb-2 animate-pulse" />
        <h3 className="text-sm font-semibold text-slate-800">
          Sensor IoT Belum Mengirim Data
        </h3>
        <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
          Perangkat Retention Kit terpasang namun belum ada riwayat telemetri yang tercatat. Pastikan mikrokontroler menyala dan terhubung ke jaringan.
        </p>
      </div>
    );
  }

  const alertLevel = latestSensorLog.alertLevel as AlertLevel;

  // Konfigurasi visual banner berdasarkan level peringatan (warna fungsional emerald, amber, red)
  const alertStyles = {
    NORMAL: {
      border: "border-emerald-200",
      bg: "bg-emerald-50",
      text: "text-emerald-900",
      badgeBg: "bg-emerald-600",
      label: "Lingkungan Normal",
      desc: "Parameter suhu, kelembapan, dan gas berada di batas kenyamanan aman.",
      Icon: CheckCircle2,
    },
    WARNING: {
      border: "border-amber-200",
      bg: "bg-amber-50",
      text: "text-amber-900",
      badgeBg: "bg-amber-600",
      label: "Peringatan Waspada",
      desc: "Kelembapan atau suhu ruangan terdeteksi di atas batas ideal.",
      Icon: AlertTriangle,
    },
    DANGER: {
      border: "border-red-200",
      bg: "bg-red-50",
      text: "text-red-900",
      badgeBg: "bg-red-600",
      label: "Bahaya Terdeteksi",
      desc: "Konsentrasi gas melebihi ambang batas normal. Segera lakukan ventilasi.",
      Icon: AlertOctagon,
    },
  }[alertLevel] || {
    border: "border-emerald-200",
    bg: "bg-emerald-50",
    text: "text-emerald-900",
    badgeBg: "bg-emerald-600",
    label: "Lingkungan Normal",
    desc: "Kondisi lingkungan rumah terkendali.",
    Icon: CheckCircle2,
  };

  const StatusIcon = alertStyles.Icon;

  // Hitung skor kesehatan rumah (100 - riskScore)
  const healthScore = Math.max(
    0,
    100 - (latestAiInsight?.riskScore ?? (alertLevel === "DANGER" ? 65 : alertLevel === "WARNING" ? 35 : 10))
  );

  return (
    <div className="space-y-4">
      {/* 1. Banner Status Lingkungan + Skor Kesehatan */}
      <div
        className={`p-4 rounded-xl border ${alertStyles.border} ${alertStyles.bg} shadow-2xs`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <StatusIcon className={`w-5 h-5 shrink-0 ${alertStyles.text}`} />
            <div>
              <span className={`text-xs font-bold ${alertStyles.text}`}>
                {alertStyles.label}
              </span>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                {alertStyles.desc}
              </p>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <div className="inline-flex flex-col items-end">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Kesehatan
              </span>
              <span className="text-sm font-extrabold text-slate-900">
                {healthScore} <span className="text-[10px] font-medium text-slate-500">/ 100</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Tiga Kartu Metrik Angka Besar */}
      <div className="grid grid-cols-3 gap-2.5">
        {/* Kelembapan */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1.5">
            <span className="text-[11px] font-medium text-slate-500">Kelembapan</span>
            <Droplet className="w-3.5 h-3.5 text-blue-500" />
          </div>
          <div>
            <div className="text-lg font-bold text-slate-900 leading-none">
              {latestSensorLog.humidity.toFixed(0)}
              <span className="text-xs font-normal text-slate-500 ml-0.5">%</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">Ideal 45 - 65%</p>
          </div>
        </div>

        {/* Intensitas Cahaya */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1.5">
            <span className="text-[11px] font-medium text-slate-500">Cahaya</span>
            <Sun className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div>
            <div className="text-lg font-bold text-slate-900 leading-none">
              {latestSensorLog.lightLux.toFixed(0)}
              <span className="text-[10px] font-normal text-slate-500 ml-0.5">Lux</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">Pencahayaan</p>
          </div>
        </div>

        {/* Gas Level */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1.5">
            <span className="text-[11px] font-medium text-slate-500">Gas</span>
            <Flame className="w-3.5 h-3.5 text-rose-500" />
          </div>
          <div>
            <div className="text-lg font-bold text-slate-900 leading-none">
              {latestSensorLog.gasLevel.toFixed(0)}
              <span className="text-[10px] font-normal text-slate-500 ml-0.5">PPM</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">Batas aman &lt; 400</p>
          </div>
        </div>
      </div>

      {/* Info Suhu Tambahan & Waktu Pembaruan */}
      <div className="flex items-center justify-between px-1 text-[11px] text-slate-400">
        <div className="flex items-center gap-1">
          <Thermometer className="w-3.5 h-3.5 text-slate-400" />
          <span>Suhu Ruangan: <strong>{latestSensorLog.temperature.toFixed(1)}°C</strong></span>
        </div>
        <div className="flex items-center gap-1">
          <Clock className="w-3.5 h-3.5" />
          <span>Update: {formatRelativeTime(latestSensorLog.createdAt)}</span>
        </div>
      </div>

      {/* 3. Kotak Sorotan Saran Perawatan AI */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4">
        <div className="flex items-center gap-2 mb-2 pb-2 border-b border-slate-100">
          <div className="p-1 rounded-md bg-indigo-50 text-indigo-600">
            <Sparkles className="w-4 h-4" />
          </div>
          <h3 className="text-xs font-bold text-slate-900">
            Saran Perawatan AI untuk Penghuni
          </h3>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          {latestAiInsight?.residentAdvice ||
            "Sirkulasi udara dan parameter ruangan saat ini stabil. Lakukan ventilasi silang setiap pagi untuk menjaga kesegaran hunian Anda."}
        </p>

        {latestAiInsight && (
          <div className="mt-3 pt-2 text-[10px] text-slate-400 flex items-center justify-between border-t border-slate-50">
            <span>Dianalisis cerdas oleh AI Developer</span>
            <span>{formatRelativeTime(latestAiInsight.createdAt)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
