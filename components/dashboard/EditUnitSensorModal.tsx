"use client";

import React, { useEffect, useState } from "react";
import { X, Cpu, AlertCircle, Loader2, CheckCircle2 } from "lucide-react";
import type { UnitRowItem } from "@/lib/units";

export interface StandbyDeviceOption {
  id: string;
  deviceCode: string;
  mode: string;
}

interface EditUnitSensorModalProps {
  unit: UnitRowItem | null;
  standbyDevices: StandbyDeviceOption[];
  onClose: () => void;
  onSuccess: (
    updatedUnit: UnitRowItem,
    updatedStandbyDevices: StandbyDeviceOption[]
  ) => void;
}

function EditUnitSensorModalContent({
  unit,
  standbyDevices,
  onClose,
  onSuccess,
}: {
  unit: UnitRowItem;
  standbyDevices: StandbyDeviceOption[];
  onClose: () => void;
  onSuccess: (
    updatedUnit: UnitRowItem,
    updatedStandbyDevices: StandbyDeviceOption[]
  ) => void;
}) {
  const activeDevice = unit.devices.find((d) => d.isActive);
  const initialHasSensor = unit.hasSensor || Boolean(activeDevice);

  const [hasSensor, setHasSensor] = useState<boolean>(initialHasSensor);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
    activeDevice?.id || ""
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

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    try {
      setIsSubmitting(true);
      setError(null);

      const res = await fetch(`/api/units/${unit.id}/sensor`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hasSensor,
          deviceId: hasSensor && selectedDeviceId ? selectedDeviceId : null,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal memperbarui status sensor unit");
      }

      onSuccess(json.unit, json.standbyDevices ?? standbyDevices);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memperbarui status sensor"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-unit-sensor-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-2xl p-6 z-10 animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-slate-900 text-white">
              <Cpu className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h3
                id="edit-unit-sensor-modal-title"
                className="text-sm font-bold text-slate-900"
              >
                Atur Sensor IoT Unit
              </h3>
              <p className="text-[11px] text-slate-500">
                Blok {unit.blockCode} &bull; {unit.cluster}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup modal pengaturan sensor"
            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Pilihan Memakai Sensor / Tanpa Sensor */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Status Pemakaian Sensor IoT
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setHasSensor(true)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  hasSensor
                    ? "border-emerald-600 bg-emerald-50 text-emerald-950 shadow-2xs"
                    : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold">Memakai Sensor</span>
                  {hasSensor && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                </div>
                <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                  Tampilkan panel kondisi sensor &amp; rekomendasi AI di portal penghuni
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setHasSensor(false);
                  setSelectedDeviceId("");
                }}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  !hasSensor
                    ? "border-slate-900 bg-slate-900 text-white shadow-2xs"
                    : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold">Tanpa Sensor</span>
                  {!hasSensor && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                </div>
                <p
                  className={`text-[10px] mt-1 leading-snug ${
                    !hasSensor ? "text-slate-300" : "text-slate-500"
                  }`}
                >
                  Hanya layanan garansi &amp; laporan kerusakan tanpa kit IoT
                </p>
              </button>
            </div>
          </div>

          {/* Pilihan Kit IoT Standby saat Memakai Sensor */}
          {hasSensor && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <label
                htmlFor="edit-unit-sensor-device"
                className="block text-xs font-semibold text-slate-800"
              >
                Perangkat Kit IoT (Opsional)
              </label>

              {activeDevice ? (
                <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 font-medium">
                  Terpasang saat ini: <strong>{activeDevice.deviceCode}</strong>
                </div>
              ) : standbyDevices.length > 0 ? (
                <select
                  id="edit-unit-sensor-device"
                  value={selectedDeviceId}
                  onChange={(e) => setSelectedDeviceId(e.target.value)}
                  className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                >
                  <option value="">
                    — Belum pilih alat (pasang perangkat nanti) —
                  </option>
                  {standbyDevices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.deviceCode} ({d.mode}) — Standby
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-[11px] text-slate-500 leading-snug">
                  Tidak ada kit IoT standby saat ini. Unit tetap ditandai{" "}
                  <strong>Memakai Sensor</strong> dan perangkat bisa dipasangkan nanti di menu Monitoring IoT.
                </p>
              )}
            </div>
          )}

          {/* Peringatan saat mematikan sensor yang sedang terpasang alat */}
          {!hasSensor && activeDevice && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-snug">
              Perangkat <strong>{activeDevice.deviceCode}</strong> yang sedang terpasang pada Blok {unit.blockCode} akan otomatis dilepas dan kembali berstatus <strong>Standby</strong>.
            </div>
          )}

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
                <span>Simpan Pengaturan</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function EditUnitSensorModal({
  unit,
  standbyDevices,
  onClose,
  onSuccess,
}: EditUnitSensorModalProps) {
  if (!unit) return null;

  return (
    <EditUnitSensorModalContent
      key={`${unit.id}-${unit.hasSensor}-${unit.devices.map((d) => d.id).join(",")}`}
      unit={unit}
      standbyDevices={standbyDevices}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}
