"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  ShieldOff,
  AlertTriangle,
  AlertCircle,
  Loader2,
} from "lucide-react";
import type { UnitRowItem, RevokeUnitAccessResponse } from "@/lib/units";

const OWNER_NAME_MAX_LENGTH = 100;

interface RevokeUnitAccessModalProps {
  unit: UnitRowItem | null;
  onClose: () => void;
  onSuccess: (rotatedUnit: UnitRowItem) => void;
}

interface RevokeUnitAccessModalContentProps {
  unit: UnitRowItem;
  onClose: () => void;
  onSuccess: (rotatedUnit: UnitRowItem) => void;
}

function RevokeUnitAccessModalContent({
  unit,
  onClose,
  onSuccess,
}: RevokeUnitAccessModalContentProps) {
  const [ownerAction, setOwnerAction] = useState<"CLEAR" | "REPLACE">("CLEAR");
  const [newOwnerName, setNewOwnerName] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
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

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    setError(null);
    setFieldError(null);

    const trimmedNewOwner = newOwnerName.trim();
    if (ownerAction === "REPLACE") {
      if (trimmedNewOwner.length === 0) {
        setFieldError(
          "Nama pemilik baru wajib diisi saat memilih opsi ganti pemilik"
        );
        return;
      }
      if (trimmedNewOwner.length > OWNER_NAME_MAX_LENGTH) {
        setFieldError(
          `Nama pemilik baru maksimal ${OWNER_NAME_MAX_LENGTH} karakter`
        );
        return;
      }
    }

    const payload =
      ownerAction === "REPLACE"
        ? { ownerAction: "REPLACE" as const, newOwnerName: trimmedNewOwner }
        : { ownerAction: "CLEAR" as const };

    try {
      setIsSubmitting(true);

      const res = await fetch(`/api/units/${unit.id}/revoke-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        let message = "Gagal mencabut hak akses penghuni";
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) message = errJson.error;
        } catch {
          // Gunakan pesan fallback jika respons bukan JSON
        }
        throw new Error(message);
      }

      const result = (await res.json()) as RevokeUnitAccessResponse;
      onSuccess(result.unit);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mencabut akses";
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
      aria-labelledby="revoke-unit-access-modal-title"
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
            <div className="p-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200">
              <ShieldOff className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="revoke-unit-access-modal-title"
                className="text-sm font-bold text-slate-900"
              >
                Cabut Hak Akses Penghuni
              </h3>
              <p className="text-[11px] text-slate-500">
                Rotasi QR &amp; tautan portal untuk Blok {unit.blockCode}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup modal cabut hak akses"
            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Ringkasan Unit */}
        <div className="mb-3.5 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-900">
              Blok {unit.blockCode}
            </span>
            <span className="text-[11px] text-slate-500">
              {unit.cluster} &bull; {unit.houseType}
            </span>
          </div>
          <p className="text-[11px] text-slate-600 mt-1">
            Pemilik saat ini:{" "}
            <strong className="font-semibold text-slate-800">
              {unit.ownerName || "Belum diisi"}
            </strong>
          </p>
        </div>

        {/* Peringatan Risiko */}
        <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div className="space-y-1 leading-snug">
            <p className="font-semibold text-red-950">
              Tautan &amp; stiker QR lama akan langsung dibatalkan permanen.
            </p>
            <p className="text-[11px] text-red-800">
              Penghuni lama tidak dapat lagi membuka portal atau mengirim
              laporan kerusakan. Riwayat tiket laporan, perangkat IoT, dan log
              sensor tetap tersimpan aman.
            </p>
          </div>
        </div>

        {/* Error API */}
        {error && (
          <div
            role="alert"
            className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Pilihan Aksi Nama Pemilik */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset className="space-y-2.5" disabled={isSubmitting}>
            <legend className="text-xs font-semibold text-slate-700 mb-1.5">
              Status Nama Pemilik Setelah Pencabutan
            </legend>

            {/* Opsi 1: CLEAR */}
            <label
              className={`flex items-start gap-2.5 p-3 rounded-xl border transition-colors cursor-pointer ${
                ownerAction === "CLEAR"
                  ? "border-slate-900 bg-slate-50"
                  : "border-slate-200 bg-white hover:bg-slate-50/70"
              }`}
            >
              <input
                type="radio"
                name="ownerAction"
                value="CLEAR"
                checked={ownerAction === "CLEAR"}
                onChange={() => {
                  setOwnerAction("CLEAR");
                  setFieldError(null);
                  setError(null);
                }}
                className="mt-0.5 accent-slate-900"
              />
              <div className="text-xs">
                <p className="font-semibold text-slate-900">
                  Kosongkan nama pemilik
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  Nama pemilik dihapus menjadi kosong (-) dan dapat diisi nanti.
                </p>
              </div>
            </label>

            {/* Opsi 2: REPLACE */}
            <div
              className={`rounded-xl border transition-colors ${
                ownerAction === "REPLACE"
                  ? "border-slate-900 bg-slate-50"
                  : "border-slate-200 bg-white hover:bg-slate-50/70"
              }`}
            >
              <label className="flex items-start gap-2.5 p-3 cursor-pointer">
                <input
                  type="radio"
                  name="ownerAction"
                  value="REPLACE"
                  checked={ownerAction === "REPLACE"}
                  onChange={() => {
                    setOwnerAction("REPLACE");
                    setError(null);
                  }}
                  className="mt-0.5 accent-slate-900"
                />
                <div className="text-xs">
                  <p className="font-semibold text-slate-900">
                    Ganti dengan nama pemilik baru
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    Langsung cantumkan nama pemilik berikutnya pada unit ini.
                  </p>
                </div>
              </label>

              {ownerAction === "REPLACE" && (
                <div className="px-3 pb-3 pt-1">
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="revoke-new-owner-name"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Nama Pemilik Baru *
                    </label>
                    <span className="text-[10px] text-slate-400">
                      {newOwnerName.length}/{OWNER_NAME_MAX_LENGTH}
                    </span>
                  </div>
                  <input
                    id="revoke-new-owner-name"
                    type="text"
                    value={newOwnerName}
                    onChange={(e) => {
                      setNewOwnerName(e.target.value);
                      if (fieldError) setFieldError(null);
                    }}
                    maxLength={OWNER_NAME_MAX_LENGTH}
                    placeholder="Contoh: Siti Rahma"
                    autoFocus
                    className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-800 placeholder:text-slate-400"
                  />
                  {fieldError && (
                    <p role="alert" className="mt-1 text-[11px] text-red-600">
                      {fieldError}
                    </p>
                  )}
                </div>
              )}
            </div>
          </fieldset>

          {/* Footer Tombol */}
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
              className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:bg-red-300 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Memproses...</span>
                </>
              ) : (
                <>
                  <ShieldOff className="w-3.5 h-3.5" />
                  <span>Cabut Akses &amp; Buat QR Baru</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function RevokeUnitAccessModal({
  unit,
  onClose,
  onSuccess,
}: RevokeUnitAccessModalProps) {
  if (!unit) return null;

  return (
    <RevokeUnitAccessModalContent
      key={`${unit.id}-${unit.qrToken}`}
      unit={unit}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}
