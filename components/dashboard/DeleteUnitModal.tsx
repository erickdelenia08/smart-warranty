"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Trash2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  Archive,
} from "lucide-react";
import type { UnitRowItem } from "@/lib/units";

interface DeleteUnitModalProps {
  unit: UnitRowItem | null;
  onClose: () => void;
  onSuccess: (deletedId: string, blockCode: string) => void;
}

interface DeleteUnitModalContentProps {
  unit: UnitRowItem;
  onClose: () => void;
  onSuccess: (deletedId: string, blockCode: string) => void;
}

function DeleteUnitModalContent({
  unit,
  onClose,
  onSuccess,
}: DeleteUnitModalContentProps) {
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const hasReports = unit._count.reports > 0;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isDeleting, onClose]);

  const handleConfirmDelete = async () => {
    if (isDeleting || hasReports) return;

    try {
      setIsDeleting(true);
      setError(null);

      const res = await fetch(`/api/units/${unit.id}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        let message = "Gagal menghapus unit properti";
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) message = errJson.error;
        } catch {
          // Gunakan pesan fallback jika respons bukan JSON
        }
        throw new Error(message);
      }

      onSuccess(unit.id, unit.blockCode);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menghapus unit";
      setError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-unit-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
        onClick={() => {
          if (!isDeleting) onClose();
        }}
      />

      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-2xl p-6 z-10 animate-in zoom-in-95 duration-150">
        {/* Header Modal */}
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-lg border ${
                hasReports
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-red-50 text-red-600 border-red-200"
              }`}
            >
              {hasReports ? (
                <Archive className="w-4 h-4" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
            </div>
            <div>
              <h3
                id="delete-unit-modal-title"
                className="text-base font-medium text-slate-900"
              >
                Hapus unit rumah
              </h3>
              <p className="text-xs text-slate-500">
                Blok {unit.blockCode} &bull; {unit.cluster}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            aria-label="Tutup modal hapus unit"
            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Ringkasan Unit */}
        <div className="mb-4 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-ui">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-slate-900">
              Blok {unit.blockCode}
            </span>
            <span className="text-xs text-slate-500">{unit.houseType}</span>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Pemilik:{" "}
            <strong className="font-medium text-slate-800">
              {unit.ownerName || "Belum diisi"}
            </strong>{" "}
            &bull; Laporan:{" "}
            <strong className="font-medium text-slate-800">
              {unit._count.reports}
            </strong>
          </p>
        </div>

        {hasReports ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-ui text-amber-950 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1 leading-snug">
                <p className="font-medium">Unit ini tidak dapat dihapus</p>
                <p className="text-xs text-amber-900">
                  Blok {unit.blockCode} sudah memiliki{" "}
                  <strong>{unit._count.reports} riwayat laporan kerusakan</strong>.
                  Demi kepentingan arsip garansi dan pencatatan riwayat perbaikan,
                  unit yang sudah memiliki laporan tidak diperbolehkan untuk
                  dihapus.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-ui font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-ui text-red-900 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1 leading-snug">
                <p className="font-medium text-red-950">
                  Penghapusan unit bersifat permanen
                </p>
                <p className="text-xs text-red-800">
                  Unit Blok {unit.blockCode} belum memiliki laporan kerusakan.
                  Jika dihapus, seluruh data sensor &amp; saran AI pada unit ini
                  akan ikut terhapus, dan perangkat sensor IoT (jika terpasang)
                  akan dilepas otomatis ke status standby.
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 rounded-lg text-ui text-red-700 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={onClose}
                className="px-4 py-2 text-ui font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-ui font-medium text-white bg-red-600 hover:bg-red-700 disabled:bg-red-300 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-2"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menghapus...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Hapus Unit</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DeleteUnitModal({
  unit,
  onClose,
  onSuccess,
}: DeleteUnitModalProps) {
  if (!unit) return null;

  return (
    <DeleteUnitModalContent
      key={unit.id}
      unit={unit}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}
