"use client";

import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  DamageCategory,
  ReportStatus,
  ServiceType,
} from "@/generated/prisma/enums";
import { DAMAGE_CATEGORIES, getDamageCategoryLabel } from "@/lib/constants";
import {
  Search,
  X,
  Phone,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Image as ImageIcon,
} from "lucide-react";
import StatusLabel from "@/components/dashboard/StatusLabel";
import BlockPlate from "@/components/ui/BlockPlate";
import { parseSubIssues } from "@/lib/sub-issues";

export interface ReportItemWithUnit {
  id: string;
  unitId: string;
  category: DamageCategory;
  customCategory?: string | null;
  subIssues: string;
  description: string | null;
  photoUrl: string | null;
  reporterWa: string | null;
  serviceType: ServiceType;
  status: ReportStatus;
  repairNote: string | null;
  createdAt: string | Date;
  unit: {
    id: string;
    blockCode: string;
    cluster: string;
    houseType: string;
    ownerName: string | null;
  };
}

interface ReportsTableManagerProps {
  initialReports: ReportItemWithUnit[];
}

const updateSchema = z.object({
  status: z.nativeEnum(ReportStatus),
  repairNote: z.string().optional(),
});

type UpdateFormInput = z.infer<typeof updateSchema>;

export default function ReportsTableManager({
  initialReports,
}: ReportsTableManagerProps) {
  const [reports, setReports] = useState<ReportItemWithUnit[]>(initialReports);
  const [selectedReport, setSelectedReport] =
    useState<ReportItemWithUnit | null>(null);

  // Filters state
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [serviceTypeFilter, setServiceTypeFilter] = useState<string>("ALL");

  // Drawer update form
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateSuccess, setUpdateSuccess] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<UpdateFormInput>({
    resolver: zodResolver(updateSchema),
  });

  const handleOpenDrawer = (report: ReportItemWithUnit) => {
    setSelectedReport(report);
    setUpdateSuccess(false);
    setUpdateError(null);
    reset({
      status: report.status,
      repairNote: report.repairNote || "",
    });
  };

  const handleCloseDrawer = () => {
    setSelectedReport(null);
    setUpdateSuccess(false);
    setUpdateError(null);
  };

  const onUpdateSubmit = async (data: UpdateFormInput) => {
    if (!selectedReport) return;

    try {
      setIsUpdating(true);
      setUpdateError(null);

      const res = await fetch(`/api/reports/${selectedReport.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || "Gagal memperbarui status laporan");
      }

      const updatedReport: ReportItemWithUnit = await res.json();

      // Update state laporan lokal
      setReports((prev) =>
        prev.map((r) => (r.id === updatedReport.id ? updatedReport : r))
      );
      setSelectedReport(updatedReport);
      setUpdateSuccess(true);

      setTimeout(() => {
        setUpdateSuccess(false);
      }, 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kendala teknis";
      setUpdateError(msg);
    } finally {
      setIsUpdating(false);
    }
  };

  // Filter logic
  const filteredReports = reports.filter((r) => {
    if (categoryFilter !== "ALL" && r.category !== categoryFilter) return false;
    if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
    if (serviceTypeFilter !== "ALL" && r.serviceType !== serviceTypeFilter)
      return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      const matchBlock = r.unit.blockCode.toLowerCase().includes(q);
      const matchCluster = r.unit.cluster.toLowerCase().includes(q);
      const matchDesc = r.description?.toLowerCase().includes(q) || false;
      const matchIssues = r.subIssues.toLowerCase().includes(q);
      const matchWa = r.reporterWa?.toLowerCase().includes(q) || false;
      if (!matchBlock && !matchCluster && !matchDesc && !matchIssues && !matchWa)
        return false;
    }

    return true;
  });

  return (
    <div className="space-y-4">
      {/* 1. Baris Filter & Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Input Pencarian */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari blok, gejala, atau nomor WA"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 transition-colors placeholder:text-slate-400 text-slate-800"
            />
          </div>

          {/* Filter Kategori */}
          <div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full py-2 px-3 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-700 cursor-pointer"
            >
              <option value="ALL">Semua kategori</option>
              {Object.values(DamageCategory).map((cat) => (
                <option key={cat} value={cat}>
                  {DAMAGE_CATEGORIES[cat]?.label || cat}
                </option>
              ))}
            </select>
          </div>

          {/* Filter Status */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full py-2 px-3 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-700 cursor-pointer"
            >
              <option value="ALL">Semua status</option>
              <option value="PENDING">Menunggu</option>
              <option value="IN_PROGRESS">Diproses</option>
              <option value="RESOLVED">Selesai</option>
            </select>
          </div>

          {/* Filter Layanan */}
          <div>
            <select
              value={serviceTypeFilter}
              onChange={(e) => setServiceTypeFilter(e.target.value)}
              className="w-full py-2 px-3 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-700 cursor-pointer"
            >
              <option value="ALL">Semua layanan</option>
              <option value="WARRANTY">Garansi</option>
              <option value="HOME_CARE">Home care</option>
            </select>
          </div>
        </div>

        {/* Counter Info */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
          <span>
            Menampilkan <strong>{filteredReports.length}</strong> dari total{" "}
            <strong>{reports.length}</strong> laporan
          </span>
          {(search ||
            categoryFilter !== "ALL" ||
            statusFilter !== "ALL" ||
            serviceTypeFilter !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setCategoryFilter("ALL");
                setStatusFilter("ALL");
                setServiceTypeFilter("ALL");
              }}
              className="text-slate-600 hover:text-slate-900 underline cursor-pointer"
            >
              Hapus filter
            </button>
          )}
        </div>
      </div>

      {/* 2. Tabel Laporan */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-3 px-4">Rumah</th>
                <th className="py-3 px-4">Kerusakan</th>
                <th className="py-3 px-4">Layanan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Masuk</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-ui text-slate-700">
              {filteredReports.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    Tidak ada laporan yang cocok
                  </td>
                </tr>
              ) : (
                filteredReports.map((report) => {
                  const isWarranty = report.serviceType === "WARRANTY";

                  return (
                    <tr
                      key={report.id}
                      onClick={() => handleOpenDrawer(report)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <BlockPlate code={report.unit.blockCode} />
                        <div className="mt-1 text-xs text-slate-400">
                          {report.unit.cluster}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="block text-base text-slate-900">
                          {getDamageCategoryLabel(report.category, report.customCategory)}
                        </span>
                        <span className="block text-slate-500">
                          {parseSubIssues(report.subIssues).join(", ")}
                        </span>
                        {report.photoUrl && (
                          <span className="mt-1 inline-flex items-center gap-2 text-slate-500">
                            <ImageIcon className="w-4 h-4" />
                            <span>Ada foto</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {isWarranty ? "Garansi" : "Home care"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusLabel status={report.status} />
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-500">
                        {new Date(report.createdAt).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                        })}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDrawer(report);
                          }}
                          className="px-4 h-10 text-ui font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
                        >
                          Tinjau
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

      {/* 3. Side Drawer dari Kanan */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-2xs transition-opacity"
            onClick={handleCloseDrawer}
          />

          {/* Drawer Panel */}
          <div className="relative w-full max-w-lg bg-white h-full shadow-2xl z-10 flex flex-col animate-in slide-in-from-right duration-200">
            {/* Header Drawer */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-medium text-slate-900">
                    Laporan #{selectedReport.id.slice(-6).toUpperCase()}
                  </h3>
                  <span className="text-ui text-slate-500">
                    {selectedReport.serviceType === "WARRANTY"
                      ? "Klaim garansi"
                      : "Home care"}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Masuk pada{" "}
                  {new Date(selectedReport.createdAt).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCloseDrawer}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Konten Drawer (Scrollable) */}
            <div className="flex-1 p-5 space-y-5 overflow-y-auto">
              {updateSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-ui flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Status dan catatan tersimpan</span>
                </div>
              )}

              {updateError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 text-ui flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{updateError}</span>
                </div>
              )}

              {/* Info Unit & Pelapor */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">
                    Unit
                  </span>
                  <BlockPlate code={selectedReport.unit.blockCode} />
                </div>
                <div className="text-ui text-slate-600">
                  <p>
                    {selectedReport.unit.cluster} &bull;{" "}
                    {selectedReport.unit.houseType}
                  </p>
                  {selectedReport.unit.ownerName && (
                    <p className="mt-1 font-medium">
                      Pemilik: {selectedReport.unit.ownerName}
                    </p>
                  )}
                </div>

                {/* Tombol WhatsApp Cepat */}
                {selectedReport.reporterWa && (
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-ui text-slate-600">
                      WA: <strong>{selectedReport.reporterWa}</strong>
                    </span>
                    <a
                      href={`https://wa.me/${selectedReport.reporterWa.replace(
                        /[^0-9]/g,
                        ""
                      )}?text=${encodeURIComponent(
                        `Halo, kami dari tim teknisi pengembang properti terkait laporan kerusakan unit ${selectedReport.unit.blockCode} (${selectedReport.category}). Kami ingin mengonfirmasi jadwal pengecekan/perbaikan.`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-3 py-2 text-ui font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                      <span>Hubungi WhatsApp</span>
                    </a>
                  </div>
                )}
              </div>

              {/* Kategori & Gejala */}
              <div>
                <h4 className="text-ui font-medium text-slate-900 mb-2">
                  Kategori
                </h4>
                <div className="text-ui text-slate-700 font-medium mb-2">
                  {getDamageCategoryLabel(
                    selectedReport.category,
                    selectedReport.customCategory
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {parseSubIssues(selectedReport.subIssues).map((chip, idx) => (
                    <span
                      key={idx}
                      className="text-xs font-medium bg-slate-100 text-slate-700 px-3 py-1 rounded-md"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              </div>

              {/* Deskripsi Tambahan */}
              {selectedReport.description && (
                <div>
                  <h4 className="text-ui font-medium text-slate-900 mb-2">
                    Keterangan penghuni
                  </h4>
                  <p className="text-ui text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200 leading-relaxed">
                    {selectedReport.description}
                  </p>
                </div>
              )}

              {/* Foto Bukti Ukuran Penuh */}
              {selectedReport.photoUrl && (
                <div>
                  <h4 className="text-ui font-medium text-slate-900 mb-2">
                    Foto
                  </h4>
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-950 dark:bg-slate-50 flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={selectedReport.photoUrl}
                      alt="Foto Bukti"
                      className="max-h-72 w-auto object-contain"
                    />
                  </div>
                </div>
              )}

              {/* Form Update Status & Catatan Perbaikan */}
              <form
                onSubmit={handleSubmit(onUpdateSubmit)}
                className="pt-4 border-t border-slate-200 space-y-4"
              >
                <div>
                  <label className="block text-ui font-medium text-slate-900 mb-2">
                    Status
                  </label>
                  <select
                    {...register("status")}
                    className="w-full py-2 px-3 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-800"
                  >
                    <option value="PENDING">Menunggu</option>
                    <option value="IN_PROGRESS">Diproses</option>
                    <option value="RESOLVED">Selesai</option>
                  </select>
                  {errors.status && (
                    <p className="mt-1 text-ui text-red-600">
                      {errors.status.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-ui font-medium text-slate-900 mb-2">
                    Catatan teknisi
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Tuliskan tindakan yang telah dilakukan teknisi (misal: penambalan nat dan waterproofing dak selesai)..."
                    {...register("repairNote")}
                    className="w-full p-3 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-800 resize-none placeholder:text-slate-400"
                  />
                  <p className="mt-1 text-xs text-slate-400">
                    Catatan ini akan tampil di tab Riwayat pada portal QR penghuni.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isUpdating}
                  className="w-full py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white text-ui font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:bg-slate-400"
                >
                  {isUpdating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menyimpan Perubahan...</span>
                    </>
                  ) : (
                    <span>Simpan</span>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
