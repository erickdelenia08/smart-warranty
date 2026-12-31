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
      <div className="h-64 sm:h-80 flex items-center justify-center text-slate-400 text-ui border border-dashed border-slate-200 rounded-xl">
        Belum ada pembacaan sensor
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
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-slate-100)" vertical={false} />
          <XAxis
            dataKey="time"
            tick={{ fontSize: 12, fill: "var(--color-slate-500)" }}
            axisLine={{ stroke: "var(--color-slate-200)" }}
            tickLine={false}
          />
          <YAxis
            yAxisId="left"
            tick={{ fontSize: 12, fill: "var(--color-slate-500)" }}
            axisLine={{ stroke: "var(--color-slate-200)" }}
            tickLine={false}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fontSize: 12, fill: "var(--color-slate-400)" }}
            axisLine={{ stroke: "var(--color-slate-200)" }}
            tickLine={false}
          />
          <Tooltip
            content={({ active, payload, label }) => {
              if (active && payload && payload.length) {
                return (
                  <div className="bg-slate-900 text-white p-3 rounded-xl text-ui shadow-xl space-y-1">
                    <p className="font-medium text-slate-300 border-b border-slate-700 pb-1 mb-1">
                      Waktu: {label}
                    </p>
                    <p className="text-slate-300 font-medium">
                      Kelembapan:{" "}
                      <span className="text-white">
                        {payload.find((p) => p.dataKey === "humidity")?.value} %
                      </span>
                    </p>
                    <p className="text-slate-300 font-medium">
                      Cahaya:{" "}
                      <span className="text-white">
                        {payload.find((p) => p.dataKey === "lightLux")?.value} Lux
                      </span>
                    </p>
                    <p className="text-slate-300 font-medium">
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
            wrapperStyle={{ fontSize: "14px", fontWeight: 400 }}
            formatter={(value) => <span className="text-slate-700">{value}</span>}
          />

          {/* Garis Kelembapan (Biru) */}
          <Line
            yAxisId="left"
            type="monotone"
            dataKey="humidity"
            name="Kelembapan (%)"
            stroke="var(--color-emerald-600)"
            strokeWidth={2.5}
            dot={{ r: 2.5, fill: "var(--color-emerald-600)" }}
            activeDot={{ r: 5 }}
          />

          {/* Garis Intensitas Cahaya (Kuning/Teal) */}
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="lightLux"
            name="Cahaya (lux)"
            stroke="var(--color-amber-600)"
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
            name="Gas (ppm)"
            stroke="var(--color-slate-500)"
            strokeWidth={2}
            dot={{ r: 2, fill: "var(--color-slate-500)" }}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
