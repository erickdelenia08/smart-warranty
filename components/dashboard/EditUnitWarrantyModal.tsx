"use client";

import React, { useEffect, useState } from "react";
import { X, CalendarPlus, AlertCircle, Loader2 } from "lucide-react";
import type { UnitRowItem } from "@/lib/units";
import { getWarrantyStatus } from "@/lib/constants";

interface EditUnitWarrantyModalProps {
  unit: UnitRowItem | null;
  onClose: () => void;
  onSuccess: (updatedUnit: UnitRowItem) => void;
}

interface EditUnitWarrantyModalContentProps {
  unit: UnitRowItem;
  onClose: () => void;
  onSuccess: (updatedUnit: UnitRowItem) => void;
}

function toDateInputValue(dateIso: string): string {
  const date = new Date(dateIso);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function EditUnitWarrantyModalContent({
  unit,
  onClose,
  onSuccess,
}: EditUnitWarrantyModalContentProps) {
  const [bastDate, setBastDate] = useState<string>(() =>
    toDateInputValue(unit.bastDate)
  );
  const [warrantyDays, setWarrantyDays] = useState<string>(() =>
    String(unit.warrantyDays)
  );
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onClose]);

  const parsedDays = Number.parseInt(warrantyDays, 10);
  const previewWarranty =
    bastDate && Number.isInteger(parsedDays) && parsedDays > 0 && parsedDays <= 3650
      ? getWarrantyStatus(new Date(`${bastDate}T00:00:00`), parsedDays)
      : null;

  const handleQuickAddDays = (extraDays: number) => {
    const current = Number.isInteger(parsedDays) && parsedDays > 0 ? parsedDays : 0;
    const next = Math.min(3650, current + extraDays);
    setWarrantyDays(String(next));
    if (error) setError(null);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    setError(null);

    if (!bastDate) {
      setError("Tanggal serah terima (BAST) wajib diisi");
      return;
    }

    if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 3650) {
      setError("Durasi garansi harus berupa bilangan bulat antara 1 sampai 3650 hari");
      return;
    }

    try {
      setIsSubmitting(true);

      const res = await fetch(`/api/units/${unit.id}/warranty`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bastDate,
          warrantyDays: parsedDays,
        }),
      });

      if (!res.ok) {
        let message = "Gagal memperbarui masa garansi unit";
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) message = errJson.error;
        } catch {
          // Gunakan pesan fallback jika respons bukan JSON
        }
        throw new Error(message);
      }

      const updatedUnit = (await res.json()) as UnitRowItem;
      onSuccess(updatedUnit);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menyimpan masa garansi";
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-unit-warranty-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-2xl p-6 z-10 animate-in zoom-in-95 duration-150">
        {/* Header Modal */}
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-50 text-amber-700 border border-amber-200">
              <CalendarPlus className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="edit-unit-warranty-modal-title"
                className="text-base font-medium text-slate-900"
              >
                Perpanjang garansi
              </h3>
              <p className="text-xs text-slate-500">
                Atur tanggal BAST &amp; durasi garansi Blok {unit.blockCode}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup modal perpanjang garansi"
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
            <span className="text-xs text-slate-500">
              {unit.cluster} &bull; {unit.houseType}
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Status saat ini:{" "}
            <strong
              className={
                unit.warranty.isActive ? "text-emerald-700" : "text-amber-700"
              }
            >
              {unit.warranty.isActive
                ? `Aktif (${unit.warranty.remainingDays} hari lagi)`
                : "Sudah berakhir"}
            </strong>
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-ui text-red-700 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="edit-warranty-bast-date"
              className="block text-ui font-medium text-slate-700 mb-1"
            >
              Tanggal serah terima (BAST) *
            </label>
            <input
              id="edit-warranty-bast-date"
              type="date"
              value={bastDate}
              onChange={(e) => {
                setBastDate(e.target.value);
                if (error) setError(null);
              }}
              disabled={isSubmitting}
              className="w-full p-2.5 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-800"
            />
          </div>

          <div>
            <label
              htmlFor="edit-warranty-days"
              className="block text-ui font-medium text-slate-700 mb-1"
            >
              Total durasi garansi (hari) *
            </label>
            <input
              id="edit-warranty-days"
              type="number"
              min={1}
              max={3650}
              value={warrantyDays}
              onChange={(e) => {
                setWarrantyDays(e.target.value);
                if (error) setError(null);
              }}
              disabled={isSubmitting}
              className="w-full p-2.5 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-800 tabular-nums"
            />

            {/* Tombol Cepat +30 Hari & +60 Hari */}
            <div className="mt-2 flex items-center gap-2">
              <span className="text-xs text-slate-500">Tambah cepat:</span>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleQuickAddDays(30)}
                className="px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md transition-colors cursor-pointer disabled:opacity-50"
              >
                +30 Hari
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleQuickAddDays(60)}
                className="px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md transition-colors cursor-pointer disabled:opacity-50"
              >
                +60 Hari
              </button>
            </div>
          </div>

          {/* Pratinjau Tanggal Berakhir Baru */}
          {previewWarranty && (
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 space-y-1">
              <p>
                Masa garansi baru berakhir pada:{" "}
                <strong>
                  {previewWarranty.expiredAt.toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </strong>
              </p>
              <p>
                {previewWarranty.isActive
                  ? `Status setelah disimpan: Aktif (sisa ${previewWarranty.remainingDays} hari)`
                  : "Status setelah disimpan: Sudah berakhir"}
              </p>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 text-ui font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-ui font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>Simpan garansi</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function EditUnitWarrantyModal({
  unit,
  onClose,
  onSuccess,
}: EditUnitWarrantyModalProps) {
  if (!unit) return null;

  return (
    <EditUnitWarrantyModalContent
      key={`${unit.id}-${unit.bastDate}-${unit.warrantyDays}`}
      unit={unit}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}
