"use client";

import React, { useEffect, useId } from "react";
import { X } from "lucide-react";

interface ConfirmDialogProps {
  title: string;
  onClose: () => void;
  /** Isi penjelasan */
  children: React.ReactNode;
  /** Tombol aksi di bagian bawah (tombol Batal sudah disediakan) */
  actions: React.ReactNode;
}

export default function ConfirmDialog({
  title,
  onClose,
  children,
  actions,
}: ConfirmDialogProps) {
  const titleId = useId();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-sm max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 id={titleId} className="text-base font-medium text-slate-900">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-ui text-slate-600 leading-relaxed space-y-3">
          {children}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-ui font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg cursor-pointer"
          >
            Batal
          </button>
          {actions}
        </div>
      </div>
    </div>
  );
}
