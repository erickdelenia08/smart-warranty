import React from "react";

/** Kode blok sebagai pelat nomor rumah, lengkap dengan dua sekrupnya. */
export default function BlockPlate({
  code,
  size = "sm",
}: {
  code: string;
  size?: "sm" | "lg";
}) {
  const isLarge = size === "lg";
  const screw = `rounded-full bg-slate-300 shrink-0 ${
    isLarge ? "w-1 h-1" : "w-[3px] h-[3px]"
  }`;

  return (
    <span
      className={`inline-flex items-center border border-slate-300 bg-white font-mono font-medium text-slate-900 whitespace-nowrap ${
        isLarge
          ? "h-7 gap-1 px-1 rounded-md text-base"
          : "h-7 gap-1 px-1 rounded text-xs"
      }`}
    >
      <span className={screw} aria-hidden="true" />
      {code}
      <span className={screw} aria-hidden="true" />
    </span>
  );
}
