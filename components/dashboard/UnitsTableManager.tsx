"use client";

import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { QRCodeCanvas } from "qrcode.react";
import {
  Building2,
  Plus,
  QrCode,
  Search,
  X,
  ExternalLink,
  Download,
  Printer,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  AlertCircle,
  Users,
  RotateCcw,
} from "lucide-react";

export interface UnitRowItem {
  id: string;
  blockCode: string;
  cluster: string;
  houseType: string;
  ownerName: string | null;
  bastDate: string;
  warrantyDays: number;
  qrToken: string;
  warranty: {
    isActive: boolean;
    remainingDays: number;
    expiredAt: string;
  };
  devices: Array<{
    id: string;
    deviceCode: string;
    mode: string;
    isActive: boolean;
    lastSeenAt: string | null;
  }>;
  _count: {
    reports: number;
    sensorLogs: number;
    deviceAccesses?: number;
  };
}

interface UnitsTableManagerProps {
  initialUnits: UnitRowItem[];
}

const addUnitFormSchema = z.object({
  blockCode: z.string().trim().min(1, "Kode blok wajib diisi (misal: A-01)"),
  cluster: z.string().trim().min(1, "Klaster / Blok wajib diisi (misal: Blok A)"),
  houseType: z.string().trim().min(1, "Tipe rumah wajib diisi (misal: Tipe 36/72)"),
  ownerName: z.string().trim().optional(),
  bastDate: z.string().min(1, "Tanggal BAST wajib diisi"),
  warrantyDays: z.number().int().positive("Durasi garansi minimal 1 hari"),
});

type AddUnitFormInput = z.infer<typeof addUnitFormSchema>;

export default function UnitsTableManager({
  initialUnits,
}: UnitsTableManagerProps) {
  const [units, setUnits] = useState<UnitRowItem[]>(initialUnits);
  const [search, setSearch] = useState("");

  // Modals state
  const [selectedUnitForQr, setSelectedUnitForQr] =
    useState<UnitRowItem | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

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

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const {
    register,
    handleSubmit,
    reset,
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
    },
  });

  const onAddUnitSubmit = async (data: AddUnitFormInput) => {
    try {
      setIsSubmitting(true);
      setAddError(null);

      const res = await fetch("/api/units", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || "Gagal menambahkan unit baru");
      }

      const createdUnit = await res.json();

      // Format unit baru untuk tabel lokal
      const newUnitRow: UnitRowItem = {
        ...createdUnit,
        warranty: {
          isActive: true,
          remainingDays: createdUnit.warrantyDays,
          expiredAt: new Date(
            new Date(createdUnit.bastDate).getTime() +
              createdUnit.warrantyDays * 24 * 60 * 60 * 1000
          ).toISOString(),
        },
        devices: [],
        _count: {
          reports: 0,
          sensorLogs: 0,
          deviceAccesses: 0,
        },
      };

      setUnits((prev) => [newUnitRow, ...prev]);
      setIsAddModalOpen(false);
      setSelectedUnitForQr(newUnitRow);
      reset();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan";
      setAddError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadQrPng = () => {
    if (!selectedUnitForQr) return;
    const canvas = document.getElementById(
      "unit-qr-canvas"
    ) as HTMLCanvasElement | null;
    if (!canvas) return;

    const pngUrl = canvas.toDataURL("image/png");
    const downloadLink = document.createElement("a");
    downloadLink.href = pngUrl;
    downloadLink.download = `Stiker-QR-${selectedUnitForQr.blockCode}.png`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
  };

  const handlePrintSticker = () => {
    window.print();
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

  const portalUrl = selectedUnitForQr
    ? `${origin || ""}/u/${selectedUnitForQr.qrToken}`
    : "";

  return (
    <div className="space-y-4">
      {/* 1. Header Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Input Pencarian */}
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Cari unit (misal: A-01), pemilik, tipe..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-800 placeholder:text-slate-400"
          />
        </div>

        {/* Tombol Tambah Unit */}
        <button
          type="button"
          onClick={() => {
            setAddError(null);
            setIsAddModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors shadow-2xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Unit Baru</span>
        </button>
      </div>

      {/* 2. Tabel Daftar Seluruh Unit */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4">Kode Blok</th>
                <th className="py-3 px-4">Klaster &amp; Tipe</th>
                <th className="py-3 px-4">Pemilik</th>
                <th className="py-3 px-4">Tanggal BAST</th>
                <th className="py-3 px-4">Sisa Garansi</th>
                <th className="py-3 px-4">Status Kit IoT</th>
                <th className="py-3 px-4">Akses Penghuni</th>
                <th className="py-3 px-4">Laporan</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {filteredUnits.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    Tidak ditemukan data unit perumahan.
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
                      <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                        Blok {unit.blockCode}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">
                          {unit.cluster}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {unit.houseType}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {unit.ownerName || "-"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-[11px] text-slate-500">
                        {new Date(unit.bastDate).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {unit.warranty.isActive ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full">
                            <ShieldCheck className="w-3 h-3 text-emerald-600" />
                            <span>Aktif ({unit.warranty.remainingDays} Hari)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-300 px-2 py-0.5 rounded-full">
                            <ShieldAlert className="w-3 h-3 text-amber-600" />
                            <span>Berakhir</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {hasActiveDevice ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span>{activeDevice?.deviceCode || "IoT Aktif"}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Tanpa Sensor
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                              (unit._count.deviceAccesses ?? 0) >= 4
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-slate-50 text-slate-700 border-slate-200"
                            }`}
                          >
                            <Users className="w-3 h-3" />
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
                                className={`w-3.5 h-3.5 ${
                                  resettingUnitId === unit.id
                                    ? "animate-spin"
                                    : ""
                                }`}
                              />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="text-xs font-semibold px-2 py-0.5 bg-slate-100 rounded-md text-slate-700">
                          {unit._count.reports} Tiket
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedUnitForQr(unit)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors shadow-2xs cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5 text-slate-600" />
                          <span>Lihat / Cetak QR</span>
                        </button>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
            onClick={() => setIsAddModalOpen(false)}
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 z-10 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-slate-900 text-white">
                  <Building2 className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  Tambah Unit Perumahan
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{addError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onAddUnitSubmit)} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kode Blok (Nomor Unit) *
                </label>
                <input
                  type="text"
                  placeholder="Contoh: A-03"
                  {...register("blockCode")}
                  className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
                {errors.blockCode && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.blockCode.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Klaster *
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Blok A"
                    {...register("cluster")}
                    className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                  {errors.cluster && (
                    <p className="mt-1 text-xs text-red-600">
                      {errors.cluster.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipe Rumah *
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Tipe 36/72"
                    {...register("houseType")}
                    className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                  {errors.houseType && (
                    <p className="mt-1 text-xs text-red-600">
                      {errors.houseType.message}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Pemilik (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Budi Santoso"
                  {...register("ownerName")}
                  className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal BAST Kunci *
                  </label>
                  <input
                    type="date"
                    {...register("bastDate")}
                    className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                  {errors.bastDate && (
                    <p className="mt-1 text-xs text-red-600">
                      {errors.bastDate.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Durasi Garansi (Hari)
                  </label>
                  <input
                    type="number"
                    defaultValue={100}
                    {...register("warrantyDays", { valueAsNumber: true })}
                    className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                  {errors.warrantyDays && (
                    <p className="mt-1 text-xs text-red-600">
                      {errors.warrantyDays.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Unit</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Modal Preview Stiker QR & Cetak */}
      {selectedUnitForQr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
            onClick={() => setSelectedUnitForQr(null)}
          />

          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 z-10 animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-slate-700" />
                <span>Stiker QR Portal Penghuni</span>
              </h3>
              <button
                type="button"
                onClick={() => setSelectedUnitForQr(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Layout Kartu Stiker Rapi (Area yang Dicetak) */}
            <div
              id="printable-sticker"
              className="bg-white border-2 border-slate-900 rounded-xl p-4 text-center shadow-xs mb-4"
            >
              {/* Header Stiker */}
              <div className="flex items-center justify-center gap-1.5 pb-2 mb-2 border-b border-slate-200">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span className="text-[11px] font-black tracking-wider uppercase text-slate-900">
                  SMART WARRANTY PORTAL
                </span>
              </div>

              {/* Identitas Blok Besar */}
              <div className="my-2">
                <h2 className="text-xl font-black text-slate-900 tracking-tight leading-none">
                  BLOK {selectedUnitForQr.blockCode}
                </h2>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                  {selectedUnitForQr.cluster} &bull; {selectedUnitForQr.houseType}
                </p>
              </div>

              {/* QR Code Canvas */}
              <div className="flex justify-center p-2.5 bg-slate-50 border border-slate-200 rounded-lg my-2.5">
                <QRCodeCanvas
                  id="unit-qr-canvas"
                  value={portalUrl}
                  size={160}
                  level="H"
                  includeMargin={true}
                />
              </div>

              {/* Petunjuk Penggunaan */}
              <p className="text-[10px] text-slate-600 leading-tight px-1 font-medium">
                Pindai (Scan) QR dengan kamera ponsel Anda untuk mengajukan klaim garansi, lapor kerusakan, atau memantau kondisi rumah.
              </p>

              <div className="mt-2.5 pt-1.5 border-t border-slate-100 text-[9px] font-semibold text-slate-400 uppercase tracking-widest">
                PROPERTY RETENTION SYSTEM
              </div>
            </div>

            {/* Aksi Modal: Buka Link, Download PNG, Print */}
            <div className="space-y-2">
              <a
                href={portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer shadow-2xs"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka Link Portal (Uji Langsung)</span>
              </a>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadQrPng}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PNG</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintSticker}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Stiker</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
