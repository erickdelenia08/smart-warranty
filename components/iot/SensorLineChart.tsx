"use client";

import React from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import { SensorLogItem } from "./SensorMetricCards";

interface SensorLineChartProps {
  logs: SensorLogItem[];
}

export default function SensorLineChart({ logs }: SensorLineChartProps) {
  if (logs.length === 0) {
    return (
      <div className="h-64 sm:h-80 flex items-center justify-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl">
        Belum ada riwayat telemetri untuk ditampilkan di grafik.
      </div>
    );
  }

  // Format data untuk charting Recharts
  const chartData = logs.map((log) => {
    const d = new Date(log.createdAt);
    return {
      time: d.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
      humidity: Math.round(log.humidity * 10) / 10,
      temperature: Math.round(log.temperature * 10) / 10,
      lightLux: Math.round(log.lightLux),
      gasLevel: Math.round(log.gasLevel),
    };
  });

  return (
    <div className="w-full h-72 sm:h-80">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={chartData}
          margin={{ top: 12, right: 16, left: -10, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
          <XAxis
            dataKey="time"
            tick={{ fontSize: 10, fill: "#64748b" }}
            axisLine={{ stroke: "#e2e8f0" }}
            tickLine={false}
          />
          <YAxis
            yAxisId="left"
            tick={{ fontSize: 10, fill: "#64748b" }}
            axisLine={{ stroke: "#e2e8f0" }}
            tickLine={false}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fontSize: 10, fill: "#94a3b8" }}
            axisLine={{ stroke: "#e2e8f0" }}
            tickLine={false}
          />
          <Tooltip
            content={({ active, payload, label }) => {
              if (active && payload && payload.length) {
                return (
                  <div className="bg-slate-900 text-white p-3 rounded-xl text-xs shadow-xl space-y-1">
                    <p className="font-bold text-slate-300 border-b border-slate-700 pb-1 mb-1">
                      Waktu: {label}
                    </p>
                    <p className="text-blue-300 font-semibold">
                      Kelembapan:{" "}
                      <span className="text-white">
                        {payload.find((p) => p.dataKey === "humidity")?.value} %
                      </span>
                    </p>
                    <p className="text-amber-300 font-semibold">
                      Cahaya:{" "}
                      <span className="text-white">
                        {payload.find((p) => p.dataKey === "lightLux")?.value} Lux
                      </span>
                    </p>
                    <p className="text-rose-300 font-semibold">
                      Gas Level:{" "}
                      <span className="text-white">
                        {payload.find((p) => p.dataKey === "gasLevel")?.value} PPM
                      </span>
                    </p>
                  </div>
                );
              }
              return null;
            }}
          />
          <Legend
            verticalAlign="top"
            height={36}
            iconType="circle"
            wrapperStyle={{ fontSize: "11px", fontWeight: 600 }}
          />

          {/* Garis Kelembapan (Biru) */}
          <Line
            yAxisId="left"
            type="monotone"
            dataKey="humidity"
            name="Kelembapan (%)"
            stroke="#2563eb"
            strokeWidth={2.5}
            dot={{ r: 2.5, fill: "#2563eb" }}
            activeDot={{ r: 5 }}
          />

          {/* Garis Intensitas Cahaya (Kuning/Teal) */}
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="lightLux"
            name="Cahaya (Lux)"
            stroke="#d97706"
            strokeWidth={2}
            strokeDasharray="4 2"
            dot={false}
            activeDot={{ r: 4 }}
          />

          {/* Garis Gas Level (Merah Rose) */}
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="gasLevel"
            name="Gas (PPM)"
            stroke="#e11d48"
            strokeWidth={2}
            dot={{ r: 2, fill: "#e11d48" }}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
