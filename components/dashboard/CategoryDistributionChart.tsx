"use client";

import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";

interface CategoryData {
  key: string;
  name: string;
  count: number;
}

interface CategoryDistributionChartProps {
  data: CategoryData[];
}

export default function CategoryDistributionChart({
  data,
}: CategoryDistributionChartProps) {
  // Sort descending by count for cleaner reading
  const sortedData = [...data].sort((a, b) => b.count - a.count);

  return (
    <div className="w-full h-64 sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          layout="vertical"
          data={sortedData}
          margin={{ top: 10, right: 24, left: 24, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
          <XAxis
            type="number"
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "#64748b" }}
            axisLine={{ stroke: "#e2e8f0" }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
            axisLine={{ stroke: "#e2e8f0" }}
            tickLine={false}
            width={65}
          />
          <Tooltip
            cursor={{ fill: "#f8fafc" }}
            content={({ active, payload }) => {
              if (active && payload && payload.length) {
                const item = payload[0].payload as CategoryData;
                return (
                  <div className="bg-slate-900 text-white px-3 py-2 rounded-lg text-xs shadow-md">
                    <p className="font-semibold">{item.name}</p>
                    <p className="text-slate-300 mt-0.5">
                      Jumlah Laporan:{" "}
                      <span className="font-bold text-white">{item.count}</span>
                    </p>
                  </div>
                );
              }
              return null;
            }}
          />
          <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={18}>
            {sortedData.map((entry, index) => (
              <Cell
                key={`cell-${index}`}
                fill={index === 0 ? "#0f172a" : index === 1 ? "#334155" : "#64748b"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
