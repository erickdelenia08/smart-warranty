"use client";

import React, { useEffect, useRef, useState } from "react";
import { DeviceMode } from "@/generated/prisma/enums";
import {
  Cpu,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Copy,
  Check,
} from "lucide-react";

export interface AddIotDeviceUnitOption {
  id: string;
  blockCode: string;
  cluster: string;
}

export interface CreatedIotDeviceItem {
  id: string;
  deviceCode: string;
  deviceKey: string;
  mode: DeviceMode;
  isActive: boolean;
  unitId: string | null;
  lastSeenAt: string | null;
  unit: {
    id: string;
    blockCode: string;
    cluster: string;
    houseType?: string;
  } | null;
}

export interface StandbyDeviceSummary {
  id: string;
  deviceCode: string;
  mode: string;
}

interface AddIotDeviceModalProps {
  isOpen: boolean;
  availableUnits: AddIotDeviceUnitOption[];
  onClose: () => void;
  onCreated: (
    device: CreatedIotDeviceItem,
    standbyDevices: StandbyDeviceSummary[]
  ) => void;
}

function AddIotDeviceModalContent({
  availableUnits,
  onClose,
  onCreated,
}: Omit<AddIotDeviceModalProps, "isOpen">) {
  const [deviceCode, setDeviceCode] = useState("");
  const [mode, setMode] = useState<DeviceMode>(DeviceMode.RETENTION_KIT);
  const [unitId, setUnitId] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdDevice, setCreatedDevice] =
    useState<CreatedIotDeviceItem | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onClose]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedCode = deviceCode.trim();
    if (!trimmedCode) {
      setError("Kode alat wajib diisi");
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const res = await fetch("/api/iot/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceCode: trimmedCode,
          mode,
          unitId: unitId || null,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal menambahkan alat IoT");
      }

      const created = json.device as CreatedIotDeviceItem;
      const standby = (json.standbyDevices ?? []) as StandbyDeviceSummary[];

      setCreatedDevice(created);
      onCreated(created, standby);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal menambahkan alat IoT"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyKey = async () => {
    if (!createdDevice) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(createdDevice.deviceKey);
      } else {
        const input = document.createElement("textarea");
        input.value = createdDevice.deviceKey;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopiedKey(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // Non-blocking
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-iot-device-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-5 z-10 animate-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-600" />
            <h3
              id="add-iot-device-modal-title"
              className="text-sm font-bold text-slate-900"
            >
              {createdDevice ? "Alat IoT Siap" : "Tambah Alat IoT"}
            </h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdDevice ? (
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                {createdDevice.deviceCode}{" "}
                {createdDevice.unit
                  ? `• Blok ${createdDevice.unit.blockCode}`
                  : "• Standby"}
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Device Key (x-device-key)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={createdDevice.deviceKey}
                  className="flex-1 p-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-800 select-all"
                />
                <button
                  type="button"
                  onClick={handleCopyKey}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer shrink-0"
                >
                  {copiedKey ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Disalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Selesai
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {error && (
              <div
                role="alert"
                className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="add-iot-device-code"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Kode Alat
              </label>
              <input
                id="add-iot-device-code"
                type="text"
                maxLength={50}
                placeholder="KIT-ESP32-03"
                value={deviceCode}
                onChange={(e) => setDeviceCode(e.target.value)}
                className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="add-iot-device-mode"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Mode
                </label>
                <select
                  id="add-iot-device-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as DeviceMode)}
                  className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 text-slate-800"
                >
                  <option value={DeviceMode.RETENTION_KIT}>Retention Kit</option>
                  <option value={DeviceMode.SENTINEL}>Sentinel</option>
                  <option value={DeviceMode.PERMANENT}>Permanent</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="add-iot-device-unit"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Unit
                </label>
                <select
                  id="add-iot-device-unit"
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 text-slate-800"
                >
                  <option value="">Standby</option>
                  {availableUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      Blok {u.blockCode}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg cursor-pointer inline-flex items-center gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Simpan</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function AddIotDeviceModal({
  isOpen,
  availableUnits,
  onClose,
  onCreated,
}: AddIotDeviceModalProps) {
  if (!isOpen) return null;

  return (
    <AddIotDeviceModalContent
      availableUnits={availableUnits}
      onClose={onClose}
      onCreated={onCreated}
    />
  );
}
