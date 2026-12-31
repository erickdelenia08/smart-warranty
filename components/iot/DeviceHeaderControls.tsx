"use client";

import React, { useState, useEffect, useRef, useSyncExternalStore } from "react";
import { DeviceMode } from "@/generated/prisma/enums";
import {
  Cpu,
  Plus,
  MoveRight,
  FlaskConical,
  Trash2,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Radio,
  KeyRound,
  Check,
} from "lucide-react";
import AddIotDeviceModal from "./AddIotDeviceModal";

export interface IotDeviceItem {
  id: string;
  deviceCode: string;
  deviceKey: string;
  mode: DeviceMode;
  isActive: boolean;
  unitId: string | null;
  lastSeenAt: string | Date | null;
  unit: {
    id: string;
    blockCode: string;
    cluster: string;
    houseType?: string;
  } | null;
}

interface UnitOption {
  id: string;
  blockCode: string;
  cluster: string;
}

interface DeviceHeaderControlsProps {
  devices: IotDeviceItem[];
  selectedDevice: IotDeviceItem | null;
  onSelectDevice: (deviceId: string) => void;
  availableUnits: UnitOption[];
  onDeviceUpdated: () => void;
  onSimulationTriggered: () => void;
}

let cachedClock = typeof window !== "undefined" ? Date.now() : 0;
const clockListeners = new Set<() => void>();
let clockInterval: ReturnType<typeof setInterval> | null = null;

function subscribeToClock(callback: () => void) {
  clockListeners.add(callback);
  if (!clockInterval && typeof window !== "undefined") {
    clockInterval = setInterval(() => {
      cachedClock = Date.now();
      clockListeners.forEach((fn) => fn());
    }, 5000);
  }
  return () => {
    clockListeners.delete(callback);
    if (clockListeners.size === 0 && clockInterval) {
      clearInterval(clockInterval);
      clockInterval = null;
    }
  };
}

function getClockSnapshot() {
  return cachedClock;
}

function getClockServerSnapshot() {
  return 0;
}

export default function DeviceHeaderControls({
  devices,
  selectedDevice,
  onSelectDevice,
  availableUnits,
  onDeviceUpdated,
  onSimulationTriggered,
}: DeviceHeaderControlsProps) {
  // Modal Add Device
  const [isAddDeviceModalOpen, setIsAddDeviceModalOpen] = useState(false);

  // Modal Delete Device
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Modal Reassign
  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
  const [targetUnitId, setTargetUnitId] = useState<string>("");
  const [targetMode, setTargetMode] = useState<DeviceMode>(
    selectedDevice?.mode || DeviceMode.RETENTION_KIT
  );
  const [isSavingMove, setIsSavingMove] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

  // Simulation state
  const [isSimulating, setIsSimulating] = useState(false);
  const [simSuccessMsg, setSimSuccessMsg] = useState<string | null>(null);
  const [simErrorMsg, setSimErrorMsg] = useState<string | null>(null);

  // Copy device key feedback state
  const [copiedDeviceId, setCopiedDeviceId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const isKeyCopied = Boolean(
    selectedDevice && copiedDeviceId === selectedDevice.id
  );

  const handleCopyDeviceKey = async () => {
    const key = selectedDevice?.deviceKey;
    const deviceId = selectedDevice?.id;
    if (!key || !deviceId) return;

    const copyWithTextareaFallback = () => {
      const textarea = document.createElement("textarea");
      textarea.value = key;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      textarea.style.pointerEvents = "none";
      document.body.appendChild(textarea);
      try {
        textarea.focus();
        textarea.select();
        const copied = document.execCommand("copy");
        if (!copied) {
          throw new Error("Perintah salin tidak didukung browser ini");
        }
      } finally {
        document.body.removeChild(textarea);
      }
    };

    try {
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(key);
        } catch {
          copyWithTextareaFallback();
        }
      } else {
        copyWithTextareaFallback();
      }

      setCopiedDeviceId(deviceId);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedDeviceId(null);
      }, 2500);
    } catch {
      setSimErrorMsg("Gagal menyalin device key ke clipboard.");
      setTimeout(() => setSimErrorMsg(null), 4000);
    }
  };

  // Clock reaktif via useSyncExternalStore tanpa efek samping render
  const currentTimestamp = useSyncExternalStore(
    subscribeToClock,
    getClockSnapshot,
    getClockServerSnapshot
  );

  // Periksa apakah perangkat sedang Live (lastSeenAt < 30 detik lalu)
  const isDeviceLive =
    selectedDevice?.lastSeenAt && currentTimestamp > 0
      ? currentTimestamp - new Date(selectedDevice.lastSeenAt).getTime() < 30000
      : false;

  const handleOpenMoveModal = () => {
    if (!selectedDevice) return;
    setTargetUnitId(selectedDevice.unitId || "");
    setTargetMode(selectedDevice.mode);
    setMoveError(null);
    setIsMoveModalOpen(true);
  };

  const handleSaveMove = async () => {
    if (!selectedDevice) return;

    try {
      setIsSavingMove(true);
      setMoveError(null);

      const res = await fetch(`/api/iot/devices/${selectedDevice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId: targetUnitId === "" ? null : targetUnitId,
          mode: targetMode,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || "Gagal memindahkan perangkat");
      }

      setIsMoveModalOpen(false);
      onDeviceUpdated();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan";
      setMoveError(msg);
    } finally {
      setIsSavingMove(false);
    }
  };

  const handleConfirmDeleteDevice = async () => {
    if (!selectedDevice || isDeleting) return;

    try {
      setIsDeleting(true);
      setDeleteError(null);

      const res = await fetch(`/api/iot/devices/${selectedDevice.id}`, {
        method: "DELETE",
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal menghapus perangkat IoT");
      }

      const removedCode = selectedDevice.deviceCode;
      setIsDeleteModalOpen(false);
      onSelectDevice("");
      onDeviceUpdated();
      setSimSuccessMsg(
        `Perangkat ${removedCode} berhasil dihapus dan siap diganti dengan kit baru.`
      );
      setTimeout(() => setSimSuccessMsg(null), 5000);
    } catch (err: unknown) {
      setDeleteError(
        err instanceof Error ? err.message : "Gagal menghapus perangkat IoT"
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRunAnomalySimulation = async () => {
    if (!selectedDevice) return;

    if (!selectedDevice.unitId) {
      setSimErrorMsg("Pasangkan perangkat ke unit terlebih dahulu sebelum pengujian.");
      setTimeout(() => setSimErrorMsg(null), 4000);
      return;
    }

    try {
      setIsSimulating(true);
      setSimSuccessMsg(null);
      setSimErrorMsg(null);

      // Kirim payload anomali tinggi (Kelembapan 84.5%, Suhu 35.2°C, Gas 320 PPM)
      const res = await fetch("/api/iot/telemetry", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-device-key": selectedDevice.deviceKey,
        },
        body: JSON.stringify({
          temperature: 35.2,
          humidity: 84.5,
          lightLux: 260,
          gasLevel: 320,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || "Simulasi anomali gagal dikirim");
      }

      const result = await res.json();
      setSimSuccessMsg(`Telemetri anomali terkirim! (Status: ${result.alertLevel})`);
      onSimulationTriggered();

      setTimeout(() => setSimSuccessMsg(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menjalankan simulasi";
      setSimErrorMsg(msg);
      setTimeout(() => setSimErrorMsg(null), 4000);
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Dropdown Pemilih Perangkat & Status Indikator */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-slate-900 text-white shrink-0">
              <Cpu className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <label htmlFor="device-selector" className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Perangkat Terpilih
              </label>
              <select
                id="device-selector"
                value={selectedDevice?.id || ""}
                onChange={(e) => onSelectDevice(e.target.value)}
                className="py-1 px-2.5 text-xs font-bold bg-slate-50 border border-slate-300 rounded-lg outline-none focus:border-slate-900 text-slate-800 cursor-pointer"
              >
                {devices.map((dev) => (
                  <option key={dev.id} value={dev.id}>
                    {dev.deviceCode} &mdash;{" "}
                    {dev.unit ? `Blok ${dev.unit.blockCode} (${dev.unit.cluster})` : "Belum Terpasang (Standby)"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Indikator Status: Live vs Standby/Offline */}
          <div className="pt-3 md:pt-0">
            {isDeviceLive ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-300">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                <span>Standby / Offline</span>
              </span>
            )}
          </div>
        </div>

        {/* Action Controls: Tambah Alat, Pindahkan Alat & Simulasi Anomali */}
        <div className="flex flex-wrap items-center gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
          <button
            type="button"
            onClick={() => setIsAddDeviceModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors shadow-2xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Alat IoT</span>
          </button>

          <button
            type="button"
            onClick={handleOpenMoveModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
          >
            <MoveRight className="w-3.5 h-3.5 text-slate-500" />
            <span>Pindahkan Alat</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyDeviceKey()}
            disabled={!selectedDevice?.deviceKey}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors shadow-2xs cursor-pointer disabled:opacity-50 ${
              isKeyCopied
                ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                : "text-slate-700 bg-white border-slate-300 hover:bg-slate-50"
            }`}
            title="Salin secret device key untuk header ESP32"
          >
            {isKeyCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Key Tersalin</span>
              </>
            ) : (
              <>
                <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                <span>Salin Device Key</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleRunAnomalySimulation}
            disabled={isSimulating || !selectedDevice}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
            title="Kirim telemetri anomali kelembapan tinggi untuk uji coba AI Lapis 2"
          >
            {isSimulating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
            ) : (
              <FlaskConical className="w-3.5 h-3.5 text-rose-600" />
            )}
            <span>Simulasi Anomali (Test)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              setIsDeleteModalOpen(true);
            }}
            disabled={!selectedDevice}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
            title="Hapus kit IoT"
          >
            <Trash2 className="w-3.5 h-3.5 text-red-600" />
            <span>Hapus</span>
          </button>
        </div>
      </div>

      {/* Pesan Sukses / Error Simulasi */}
      {simSuccessMsg && (
        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
          <span>{simSuccessMsg}</span>
        </div>
      )}

      {simErrorMsg && (
        <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-600" />
          <span>{simErrorMsg}</span>
        </div>
      )}

      {/* Modal Tambah Perangkat IoT Baru */}
      <AddIotDeviceModal
        isOpen={isAddDeviceModalOpen}
        availableUnits={availableUnits}
        onClose={() => setIsAddDeviceModalOpen(false)}
        onCreated={(created) => {
          onDeviceUpdated();
          onSelectDevice(created.id);
        }}
      />

      {/* Modal Konfirmasi Hapus Perangkat IoT */}
      {isDeleteModalOpen && selectedDevice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-iot-device-modal-title"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
            onClick={() => {
              if (!isDeleting) setIsDeleteModalOpen(false);
            }}
          />
          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-5 z-10 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between mb-3">
              <h3
                id="delete-iot-device-modal-title"
                className="text-sm font-bold text-slate-900"
              >
                Hapus <span className="font-mono">{selectedDevice.deviceCode}</span>?
              </h3>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setIsDeleteModalOpen(false)}
                aria-label="Tutup modal"
                className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="mb-3 p-2.5 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs flex items-center gap-2"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              Alat dan riwayat log sensornya akan dihapus permanen.
              {selectedDevice.unit
                ? ` Blok ${selectedDevice.unit.blockCode} tetap siap dipasangi kit pengganti.`
                : ""}
            </p>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDeleteDevice}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:bg-red-400 rounded-lg cursor-pointer inline-flex items-center gap-1.5"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Menghapus...</span>
                  </>
                ) : (
                  <span>Hapus</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pindahkan Alat */}
      {isMoveModalOpen && selectedDevice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
            onClick={() => setIsMoveModalOpen(false)}
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 z-10 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-slate-800" />
                <h3 className="text-sm font-bold text-slate-900">
                  Konfigurasi &amp; Pindahkan Perangkat
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsMoveModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {moveError && (
              <div className="mb-3 p-2.5 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{moveError}</span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kode Perangkat
                </label>
                <input
                  type="text"
                  disabled
                  value={selectedDevice.deviceCode}
                  className="w-full p-2 text-xs bg-slate-100 border border-slate-200 rounded-lg text-slate-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pilih Unit Pemasangan
                </label>
                <select
                  value={targetUnitId}
                  onChange={(e) => setTargetUnitId(e.target.value)}
                  className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 text-slate-800"
                >
                  <option value="">-- Lepas Perangkat (Mode Standby) --</option>
                  {availableUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      Blok {u.blockCode} &mdash; {u.cluster}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  Pilih &quot;Lepas Perangkat&quot; jika kit dipindahkan kembali ke gudang pemeliharaan.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mode Operasional Alat
                </label>
                <select
                  value={targetMode}
                  onChange={(e) => setTargetMode(e.target.value as DeviceMode)}
                  className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 text-slate-800"
                >
                  <option value={DeviceMode.RETENTION_KIT}>
                    RETENTION_KIT (Kit Masa Garansi 100 Hari)
                  </option>
                  <option value={DeviceMode.SENTINEL}>
                    SENTINEL (Pemantauan Khusus Investigasi)
                  </option>
                  <option value={DeviceMode.PERMANENT}>
                    PERMANENT (Sensor Permanen Unit Premium)
                  </option>
                </select>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsMoveModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveMove}
                  disabled={isSavingMove}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  {isSavingMove ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Perubahan</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
