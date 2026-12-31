import React from "react";

const STATUS = {
  PENDING: { label: "Menunggu", dot: "bg-red-600" },
  IN_PROGRESS: { label: "Diproses", dot: "bg-amber-600" },
  RESOLVED: { label: "Selesai", dot: "bg-emerald-600" },
} as const;

export default function StatusLabel({ status }: { status: keyof typeof STATUS }) {
  const { label, dot } = STATUS[status];
  return (
    <span className="inline-flex items-center gap-2 text-slate-800">
      <span className={`w-2 h-2 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}
