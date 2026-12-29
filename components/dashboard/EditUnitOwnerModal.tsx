"use client";

import React, { useEffect, useState } from "react";
import { X, Pencil, Lock, AlertCircle, Loader2 } from "lucide-react";
import type { UnitRowItem } from "@/lib/units";

const OWNER_NAME_MAX_LENGTH = 100;

interface EditUnitOwnerModalProps {
  unit: UnitRowItem | null;
  onClose: () => void;
  onSuccess: (updatedUnit: UnitRowItem) => void;
}

interface EditUnitOwnerModalContentProps {
  unit: UnitRowItem;
  onClose: () => void;
  onSuccess: (updatedUnit: UnitRowItem) => void;
}

function EditUnitOwnerModalContent({
  unit,
  onClose,
  onSuccess,
}: EditUnitOwnerModalContentProps) {
  const [ownerName, setOwnerName] = useState(unit.ownerName ?? "");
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

  const formattedBastDate = new Date(unit.bastDate).toLocaleDateString(
    "id-ID",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
    }
  );

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmed = ownerName.trim();
    if (trimmed.length > OWNER_NAME_MAX_LENGTH) {
      setError(`Nama pemilik maksimal ${OWNER_NAME_MAX_LENGTH} karakter`);
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const res = await fetch(`/api/units/${unit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: trimmed === "" ? null : trimmed,
        }),
      });

      if (!res.ok) {
        let message = "Gagal memperbarui nama pemilik";
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) message = errJson.error;
        } catch {
          // Gunakan pesan fallback jika body bukan JSON
        }
        throw new Error(message);
      }

      const updatedUnit = (await res.json()) as UnitRowItem;
      onSuccess(updatedUnit);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan";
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
      aria-labelledby="edit-unit-owner-modal-title"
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
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-slate-900 text-white">
              <Pencil className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="edit-unit-owner-modal-title"
                className="text-sm font-bold text-slate-900"
              >
                Edit Profil Rumah
              </h3>
              <p className="text-[11px] text-slate-500">
                Perbarui nama pemilik Blok {unit.blockCode}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup modal edit profil rumah"
            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Ringkasan Spesifikasi Unit (Read-Only / Terkunci) */}
        <div className="mb-4 rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>Informasi Unit (Terkunci)</span>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Kode Blok
              </dt>
              <dd className="font-bold text-slate-900 mt-0.5">
                Blok {unit.blockCode}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Klaster
              </dt>
              <dd className="font-semibold text-slate-800 mt-0.5">
                {unit.cluster}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Tipe Rumah
              </dt>
              <dd className="font-semibold text-slate-800 mt-0.5">
                {unit.houseType}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Tanggal BAST
              </dt>
              <dd className="font-semibold text-slate-800 mt-0.5">
                {formattedBastDate}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Durasi Garansi
              </dt>
              <dd className="font-semibold text-slate-800 mt-0.5">
                {unit.warrantyDays} Hari
              </dd>
            </div>
          </dl>

          <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-200/80 leading-snug">
            Data spesifikasi rumah bersifat tetap dan tidak dapat diubah. Hanya{" "}
            <strong className="font-semibold text-slate-700">
              Nama Pemilik
            </strong>{" "}
            yang dapat diperbarui di sini.
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            role="alert"
            className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Form Edit Nama Pemilik (Satu-satunya field editable) */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="edit-unit-owner-name"
                className="block text-xs font-semibold text-slate-700"
              >
                Nama Pemilik
              </label>
              <span className="text-[11px] text-slate-400">
                {ownerName.length}/{OWNER_NAME_MAX_LENGTH}
              </span>
            </div>
            <input
              id="edit-unit-owner-name"
              type="text"
              value={ownerName}
              onChange={(e) => {
                setOwnerName(e.target.value);
                if (error) setError(null);
              }}
              maxLength={OWNER_NAME_MAX_LENGTH}
              disabled={isSubmitting}
              placeholder="Contoh: Budi Santoso"
              autoFocus
              className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 disabled:bg-slate-50 text-slate-800 placeholder:text-slate-400"
            />
            <p className="mt-1.5 text-[11px] text-slate-500 leading-snug">
              Kosongkan kolom ini jika ingin menghapus nama pemilik (akan
              ditampilkan sebagai <span className="font-mono">-</span>).
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>Simpan Perubahan</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function EditUnitOwnerModal({
  unit,
  onClose,
  onSuccess,
}: EditUnitOwnerModalProps) {
  if (!unit) return null;

  return (
    <EditUnitOwnerModalContent
      key={`${unit.id}-${unit.ownerName ?? ""}`}
      unit={unit}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}
