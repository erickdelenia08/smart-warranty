"use client";

import React, { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Plus,
  QrCode,
  Search,
  X,
  ShieldOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  Cpu,
  Trash2,
} from "lucide-react";
import BlockPlate from "@/components/ui/BlockPlate";
import type { UnitRowItem } from "@/lib/units";
import UnitQrModal from "./UnitQrModal";
import EditUnitOwnerModal from "./EditUnitOwnerModal";
import EditUnitWarrantyModal from "./EditUnitWarrantyModal";
import DeleteUnitModal from "./DeleteUnitModal";
import RevokeUnitAccessModal from "./RevokeUnitAccessModal";
import EditUnitSensorModal, {
  StandbyDeviceOption,
} from "./EditUnitSensorModal";

export type { UnitRowItem } from "@/lib/units";

interface UnitsTableManagerProps {
  initialUnits: UnitRowItem[];
  initialStandbyDevices?: StandbyDeviceOption[];
}

const addUnitFormSchema = z.object({
  blockCode: z
    .string()
    .trim()
    .min(1, "Kode blok wajib diisi (misal: A-01)")
    .max(50, "Kode blok maksimal 50 karakter"),
  cluster: z
    .string()
    .trim()
    .min(1, "Klaster / Blok wajib diisi (misal: Blok A)")
    .max(100, "Klaster maksimal 100 karakter"),
  houseType: z
    .string()
    .trim()
    .min(1, "Tipe rumah wajib diisi (misal: Tipe 36/72)")
    .max(100, "Tipe rumah maksimal 100 karakter"),
  ownerName: z
    .string()
    .trim()
    .max(100, "Nama pemilik maksimal 100 karakter")
    .optional(),
  bastDate: z.string().min(1, "Tanggal BAST wajib diisi"),
  warrantyDays: z
    .number({ message: "Durasi garansi wajib berupa angka" })
    .int("Durasi garansi harus berupa bilangan bulat")
    .positive("Durasi garansi minimal 1 hari"),
  hasSensor: z.boolean(),
  deviceId: z.string().optional(),
});

type AddUnitFormInput = z.infer<typeof addUnitFormSchema>;

export default function UnitsTableManager({
  initialUnits,
  initialStandbyDevices = [],
}: UnitsTableManagerProps) {
  const [units, setUnits] = useState<UnitRowItem[]>(initialUnits);
  const [standbyDevices, setStandbyDevices] = useState<StandbyDeviceOption[]>(
    initialStandbyDevices
  );
  const [search, setSearch] = useState("");

  // Modals state
  const [selectedUnitForQr, setSelectedUnitForQr] =
    useState<UnitRowItem | null>(null);
  const [qrBannerMessage, setQrBannerMessage] = useState<string | null>(null);
  const [selectedUnitForEdit, setSelectedUnitForEdit] =
    useState<UnitRowItem | null>(null);
  const [selectedUnitForWarranty, setSelectedUnitForWarranty] =
    useState<UnitRowItem | null>(null);
  const [selectedUnitForSensor, setSelectedUnitForSensor] =
    useState<UnitRowItem | null>(null);
  const [selectedUnitForRevoke, setSelectedUnitForRevoke] =
    useState<UnitRowItem | null>(null);
  const [selectedUnitForDelete, setSelectedUnitForDelete] =
    useState<UnitRowItem | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Page toast state
  const [pageToast, setPageToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Add unit form state
  const [addError, setAddError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resettingUnitId, setResettingUnitId] = useState<string | null>(null);

  const handleResetUnitAccess = async (unitId: string, blockCode: string) => {
    const ok = window.confirm(
      `Reset seluruh slot perangkat penghuni pada Blok ${blockCode}? Semua perangkat penghuni harus scan QR ulang.`
    );
    if (!ok) return;

    try {
      setResettingUnitId(unitId);
      const res = await fetch(`/api/units/${unitId}/access`, {
        method: "DELETE",
      });
      if (res.ok) {
        setUnits((prev) =>
          prev.map((u) =>
            u.id === unitId
              ? { ...u, _count: { ...u._count, deviceAccesses: 0 } }
              : u
          )
        );
      }
    } finally {
      setResettingUnitId(null);
    }
  };

  const showPageToast = (message: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setPageToast(message);
    toastTimerRef.current = setTimeout(() => {
      setPageToast(null);
      toastTimerRef.current = null;
    }, 5000);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Tutup modal Tambah Unit saat Escape ditekan
  useEffect(() => {
    if (!isAddModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        setIsAddModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAddModalOpen, isSubmitting]);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<AddUnitFormInput>({
    resolver: zodResolver(addUnitFormSchema),
    defaultValues: {
      blockCode: "",
      cluster: "Blok A",
      houseType: "Tipe 36/72",
      ownerName: "",
      bastDate: "",
      warrantyDays: 100,
      hasSensor: false,
      deviceId: "",
    },
  });

  const addUnitHasSensor = watch("hasSensor");

  const onAddUnitSubmit = async (data: AddUnitFormInput) => {
    try {
      setIsSubmitting(true);
      setAddError(null);

      const res = await fetch("/api/units", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...data,
          deviceId: data.hasSensor && data.deviceId ? data.deviceId : null,
        }),
      });

      if (!res.ok) {
        let message = "Gagal menambahkan unit baru";
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) message = errJson.error;
        } catch {
          // Gunakan pesan fallback jika respons bukan JSON
        }
        throw new Error(message);
      }

      const createdUnit = (await res.json()) as UnitRowItem;

      setUnits((prev) => [createdUnit, ...prev]);
      if (data.hasSensor && data.deviceId) {
        setStandbyDevices((prev) => prev.filter((d) => d.id !== data.deviceId));
      }
      setIsAddModalOpen(false);
      reset();

      // Otomatis buka Modal QR dengan banner sukses
      setQrBannerMessage(
        `Unit Blok ${createdUnit.blockCode} ditambahkan. Stiker QR dan portal penghuni siap dipakai.`
      );
      setSelectedUnitForQr(createdUnit);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan";
      setAddError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSensorSuccess = (
    updatedUnit: UnitRowItem,
    updatedStandbyDevices: StandbyDeviceOption[]
  ) => {
    setUnits((prev) =>
      prev.map((u) => (u.id === updatedUnit.id ? updatedUnit : u))
    );
    setStandbyDevices(updatedStandbyDevices);
    setSelectedUnitForSensor(null);
    showPageToast(
      `Status sensor Blok ${updatedUnit.blockCode} diperbarui menjadi ${
        updatedUnit.hasSensor ? "Memakai Sensor" : "Tanpa Sensor"
      }.`
    );
  };

  const handleEditOwnerSuccess = (updatedUnit: UnitRowItem) => {
    setUnits((prev) =>
      prev.map((u) => (u.id === updatedUnit.id ? updatedUnit : u))
    );
    setSelectedUnitForEdit(null);
    showPageToast(
      `Nama pemilik Blok ${updatedUnit.blockCode} berhasil diperbarui.`
    );
  };

  const handleEditWarrantySuccess = (updatedUnit: UnitRowItem) => {
    setUnits((prev) =>
      prev.map((u) => (u.id === updatedUnit.id ? updatedUnit : u))
    );
    setSelectedUnitForWarranty(null);
    showPageToast(
      `Masa garansi Blok ${updatedUnit.blockCode} berhasil diperbarui (${updatedUnit.warrantyDays} hari).`
    );
  };

  const handleDeleteUnitSuccess = (deletedId: string, blockCode: string) => {
    const deletedUnit = units.find((u) => u.id === deletedId);
    if (deletedUnit && deletedUnit.devices.length > 0) {
      const detachedDevices: StandbyDeviceOption[] = deletedUnit.devices.map(
        (d) => ({
          id: d.id,
          deviceCode: d.deviceCode,
          mode: d.mode,
        })
      );
      setStandbyDevices((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const additions = detachedDevices.filter((d) => !existingIds.has(d.id));
        return [...prev, ...additions];
      });
    }
    setUnits((prev) => prev.filter((u) => u.id !== deletedId));
    setSelectedUnitForDelete(null);
    showPageToast(`Unit Blok ${blockCode} berhasil dihapus.`);
  };

  const handleRevokeAccessSuccess = (rotatedUnit: UnitRowItem) => {
    setUnits((prev) =>
      prev.map((u) => (u.id === rotatedUnit.id ? rotatedUnit : u))
    );
    setSelectedUnitForRevoke(null);
    setQrBannerMessage(
      "Akses penghuni lama telah dicabut. QR & tautan baru siap diberikan ke pemilik baru."
    );
    setSelectedUnitForQr(rotatedUnit);
  };

  // Filter search
  const filteredUnits = units.filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.blockCode.toLowerCase().includes(q) ||
      u.cluster.toLowerCase().includes(q) ||
      u.houseType.toLowerCase().includes(q) ||
      (u.ownerName && u.ownerName.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4">
      {/* 1. Header Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Input Pencarian */}
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Cari blok, pemilik, atau tipe"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-800 placeholder:text-slate-400"
          />
        </div>

        {/* Tombol Tambah Unit */}
        <button
          type="button"
          onClick={() => {
            setAddError(null);
            setIsAddModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-ui font-medium rounded-lg transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah unit</span>
        </button>
      </div>

      {/* Banner Toast Sukses Halaman */}
      {pageToast && (
        <div
          role="status"
          aria-live="polite"
          className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 text-ui text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">{pageToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setPageToast(null)}
            aria-label="Tutup notifikasi"
            className="p-0.5 text-emerald-700 hover:text-emerald-950 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. Tabel Daftar Seluruh Unit */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-3 px-3">Rumah</th>
                <th className="py-3 px-3">Pemilik</th>
                <th className="py-3 px-3">Garansi</th>
                <th className="py-3 px-3">Sensor</th>
                <th className="py-3 px-3">Perangkat</th>
                <th className="py-3 px-3">Laporan</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-ui text-slate-700">
              {filteredUnits.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Tidak ada unit yang cocok
                  </td>
                </tr>
              ) : (
                filteredUnits.map((unit) => {
                  const hasActiveDevice = unit.devices.some((d) => d.isActive);
                  const activeDevice = unit.devices.find((d) => d.isActive);

                  return (
                    <tr
                      key={unit.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-3">
                        <BlockPlate code={unit.blockCode} />
                        <div className="mt-1 text-xs text-slate-500">
                          {unit.cluster}
                          <br />
                          {unit.houseType}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-800">
                        <div>{unit.ownerName || "Belum diisi"}</div>
                        <button
                          type="button"
                          title="Ubah nama pemilik"
                          aria-label={`Ubah nama pemilik Blok ${unit.blockCode}`}
                          onClick={() => setSelectedUnitForEdit(unit)}
                          className="py-1 text-slate-600 underline underline-offset-4 hover:text-slate-950 transition-colors cursor-pointer"
                        >
                          Ubah
                        </button>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {unit.warranty.isActive ? (
                          <span className="tabular-nums">
                            {unit.warranty.remainingDays} hari lagi
                          </span>
                        ) : (
                          <span className="text-slate-500">Berakhir</span>
                        )}
                        <div className="mt-1 text-xs text-slate-500">
                          Serah terima
                          <br />
                          {new Date(unit.bastDate).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </div>
                        <button
                          type="button"
                          title="Perpanjang atau ubah masa garansi"
                          aria-label={`Perpanjang garansi Blok ${unit.blockCode}`}
                          onClick={() => setSelectedUnitForWarranty(unit)}
                          className="py-1 text-slate-600 underline underline-offset-4 hover:text-slate-950 transition-colors cursor-pointer"
                        >
                          Perpanjang Garansi
                        </button>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col items-start">
                          {hasActiveDevice ? (
                            <span className="inline-flex items-center gap-2 font-mono text-xs text-slate-800">
                              <span className="w-2 h-2 rounded-full bg-emerald-600" />
                              <span>
                                {activeDevice?.deviceCode || "IoT Aktif"}
                              </span>
                            </span>
                          ) : unit.hasSensor ? (
                            <span className="inline-flex items-center gap-2 text-slate-600">
                              <span className="w-2 h-2 rounded-full bg-slate-300" />
                              <span>Belum dipasang</span>
                            </span>
                          ) : (
                            <span className="text-slate-500">
                              Tanpa sensor
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedUnitForSensor(unit)}
                            title={`Atur status sensor Blok ${unit.blockCode}`}
                            className="py-1 text-slate-600 underline underline-offset-4 hover:text-slate-950 transition-colors cursor-pointer"
                          >
                            Ubah
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`tabular-nums ${
                              (unit._count.deviceAccesses ?? 0) >= 4
                                ? "text-amber-700 font-medium"
                                : ""
                            }`}
                          >
                            <span>{unit._count.deviceAccesses ?? 0}/4</span>
                          </span>
                          {(unit._count.deviceAccesses ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                handleResetUnitAccess(unit.id, unit.blockCode)
                              }
                              disabled={resettingUnitId === unit.id}
                              title="Reset akses perangkat unit ini"
                              className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <RotateCcw
                                className={`w-4 h-4 ${
                                  resettingUnitId === unit.id
                                    ? "animate-spin"
                                    : ""
                                }`}
                              />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="tabular-nums">{unit._count.reports}</span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            title="Lihat / Cetak QR"
                            aria-label={`Lihat atau cetak QR Blok ${unit.blockCode}`}
                            onClick={() => {
                              setQrBannerMessage(null);
                              setSelectedUnitForQr(unit);
                            }}
                            className="inline-flex items-center gap-2 px-3 py-2 text-ui font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          >
                            <QrCode className="w-4 h-4 text-slate-600" />
                            <span>QR</span>
                          </button>

                          <button
                            type="button"
                            title="Cabut Hak Akses Penghuni"
                            aria-label={`Cabut hak akses penghuni Blok ${unit.blockCode}`}
                            onClick={() => setSelectedUnitForRevoke(unit)}
                            className="inline-flex items-center gap-2 px-3 py-2 text-ui font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors cursor-pointer"
                          >
                            <ShieldOff className="w-4 h-4 text-red-600" />
                            <span>Cabut akses</span>
                          </button>

                          <button
                            type="button"
                            title={
                              unit._count.reports > 0
                                ? "Unit memiliki laporan kerusakan — lihat info arsip"
                                : "Hapus Unit"
                            }
                            aria-label={`Hapus unit Blok ${unit.blockCode}`}
                            onClick={() => setSelectedUnitForDelete(unit)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-ui font-medium text-slate-700 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 border border-slate-300 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>Hapus Unit</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Modal Tambah Unit Baru */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-unit-modal-title"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
            onClick={() => {
              if (!isSubmitting) setIsAddModalOpen(false);
            }}
          />
          <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-2xl p-6 z-10 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <h3
                  id="add-unit-modal-title"
                  className="text-base font-medium text-slate-900"
                >
                  Tambah unit perumahan
                </h3>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Tutup modal tambah unit"
                className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div
                role="alert"
                className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-ui text-red-700 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{addError}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit(onAddUnitSubmit)}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="add-unit-block-code"
                  className="block text-ui font-medium text-slate-700 mb-1"
                >
                  Kode Blok (Nomor Unit) *
                </label>
                <input
                  id="add-unit-block-code"
                  type="text"
                  placeholder="Contoh: A-03"
                  {...register("blockCode")}
                  className="w-full p-2 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
                {errors.blockCode && (
                  <p className="mt-1 text-ui text-red-600">
                    {errors.blockCode.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="add-unit-cluster"
                    className="block text-ui font-medium text-slate-700 mb-1"
                  >
                    Klaster *
                  </label>
                  <input
                    id="add-unit-cluster"
                    type="text"
                    placeholder="Contoh: Blok A"
                    {...register("cluster")}
                    className="w-full p-2 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                  {errors.cluster && (
                    <p className="mt-1 text-ui text-red-600">
                      {errors.cluster.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="add-unit-house-type"
                    className="block text-ui font-medium text-slate-700 mb-1"
                  >
                    Tipe Rumah *
                  </label>
                  <input
                    id="add-unit-house-type"
                    type="text"
                    placeholder="Contoh: Tipe 36/72"
                    {...register("houseType")}
                    className="w-full p-2 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                  {errors.houseType && (
                    <p className="mt-1 text-ui text-red-600">
                      {errors.houseType.message}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="add-unit-owner-name"
                  className="block text-ui font-medium text-slate-700 mb-1"
                >
                  Nama pemilik (opsional)
                </label>
                <input
                  id="add-unit-owner-name"
                  type="text"
                  maxLength={100}
                  placeholder="Contoh: Budi Santoso"
                  {...register("ownerName")}
                  className="w-full p-2 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
                {errors.ownerName && (
                  <p className="mt-1 text-ui text-red-600">
                    {errors.ownerName.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="add-unit-bast-date"
                    className="block text-ui font-medium text-slate-700 mb-1"
                  >
                    Tanggal BAST Kunci *
                  </label>
                  <input
                    id="add-unit-bast-date"
                    type="date"
                    {...register("bastDate")}
                    className="w-full p-2 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                  {errors.bastDate && (
                    <p className="mt-1 text-ui text-red-600">
                      {errors.bastDate.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="add-unit-warranty-days"
                    className="block text-ui font-medium text-slate-700 mb-1"
                  >
                    Durasi garansi (hari)
                  </label>
                  <input
                    id="add-unit-warranty-days"
                    type="number"
                    min={1}
                    defaultValue={100}
                    {...register("warrantyDays", { valueAsNumber: true })}
                    className="w-full p-2 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                  {errors.warrantyDays && (
                    <p className="mt-1 text-ui text-red-600">
                      {errors.warrantyDays.message}
                    </p>
                  )}
                </div>
              </div>

              {/* Opsi Pemakaian Sensor IoT */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <span className="block text-ui font-medium text-slate-800">
                  Pemakaian sensor ioT
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setValue("hasSensor", true)}
                    className={`px-3 py-2 rounded-lg border text-ui font-medium transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                      addUnitHasSensor
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    <Cpu className="w-4 h-4" />
                    <span>Memakai sensor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setValue("hasSensor", false);
                      setValue("deviceId", "");
                    }}
                    className={`px-3 py-2 rounded-lg border text-ui font-medium transition-colors cursor-pointer ${
                      !addUnitHasSensor
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    Tanpa sensor
                  </button>
                </div>

                {addUnitHasSensor && (
                  <div>
                    <label
                      htmlFor="add-unit-sensor-device"
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      Pasangkan Kit ioT standby (opsional)
                    </label>
                    {standbyDevices.length > 0 ? (
                      <select
                        id="add-unit-sensor-device"
                        {...register("deviceId")}
                        className="w-full p-2 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                      >
                        <option value="">
                          — Pasang perangkat nanti (aktifkan status sensor dulu) —
                        </option>
                        {standbyDevices.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.deviceCode} ({d.mode}) — Standby
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Belum ada kit IoT standby; unit tetap ditandai memakai sensor dan perangkat dapat dipasang nanti.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-ui font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-ui font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg transition-colors cursor-pointer flex items-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan unit</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Modal Preview Stiker QR, Salin Link & Cetak */}
      <UnitQrModal
        unit={selectedUnitForQr}
        bannerMessage={qrBannerMessage}
        onClose={() => {
          setSelectedUnitForQr(null);
          setQrBannerMessage(null);
        }}
      />

      {/* 5. Modal Edit Profil Rumah (Hanya Nama Pemilik) */}
      <EditUnitOwnerModal
        unit={selectedUnitForEdit}
        onClose={() => setSelectedUnitForEdit(null)}
        onSuccess={handleEditOwnerSuccess}
      />

      {/* 5a. Modal Perpanjang Garansi Unit */}
      <EditUnitWarrantyModal
        unit={selectedUnitForWarranty}
        onClose={() => setSelectedUnitForWarranty(null)}
        onSuccess={handleEditWarrantySuccess}
      />

      {/* 5b. Modal Atur Status Sensor IoT Unit */}
      <EditUnitSensorModal
        unit={selectedUnitForSensor}
        standbyDevices={standbyDevices}
        onClose={() => setSelectedUnitForSensor(null)}
        onSuccess={handleEditSensorSuccess}
      />

      {/* 6. Modal Konfirmasi Cabut Hak Akses Penghuni */}
      <RevokeUnitAccessModal
        unit={selectedUnitForRevoke}
        onClose={() => setSelectedUnitForRevoke(null)}
        onSuccess={handleRevokeAccessSuccess}
      />

      {/* 7. Modal Hapus Unit (Blokir jika punya laporan) */}
      <DeleteUnitModal
        unit={selectedUnitForDelete}
        onClose={() => setSelectedUnitForDelete(null)}
        onSuccess={handleDeleteUnitSuccess}
      />
    </div>
  );
}
