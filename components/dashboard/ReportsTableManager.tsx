"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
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
  RefreshCw,
  BellRing,
  Camera,
  Trash2,
} from "lucide-react";
import StatusLabel from "@/components/dashboard/StatusLabel";
import BlockPlate from "@/components/ui/BlockPlate";
import { parseSubIssues } from "@/lib/sub-issues";

const POLL_INTERVAL_MS = 15_000;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_COMPRESSED_BYTES = 2 * 1024 * 1024;

export interface ReportItemWithUnit {
  id: string;
  unitId: string;
  category: DamageCategory;
  customCategory?: string | null;
  subIssues: string;
  description: string | null;
  photoUrl: string | null;
  repairPhotoUrl: string | null;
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

async function compressRepairImage(
  file: File,
  maxWidth = 800,
  quality = 0.75
): Promise<File> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Gagal menginisialisasi canvas kompresi gambar"));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Gagal mengompresi gambar bukti perbaikan"));
              return;
            }
            const compressedFile = new File([blob], "repair-proof.jpg", {
              type: "image/jpeg",
            });
            resolve(compressedFile);
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = () =>
        reject(new Error("File gambar tidak dapat dibaca atau rusak"));
    };
    reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
  });
}

function formatSyncTime(date: Date): string {
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function ReportsTableManager({
  initialReports,
}: ReportsTableManagerProps) {
  const [reports, setReports] = useState<ReportItemWithUnit[]>(initialReports);
  const [selectedReport, setSelectedReport] =
    useState<ReportItemWithUnit | null>(null);

  // Auto-refresh & new report detection state
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [newReportIds, setNewReportIds] = useState<Set<string>>(
    () => new Set()
  );
  const knownIdsRef = useRef<Set<string>>(
    new Set(initialReports.map((r) => r.id))
  );
  const isFetchingRef = useRef(false);

  // Filters state
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [serviceTypeFilter, setServiceTypeFilter] = useState<string>("ALL");

  // Drawer update form & repair photo state
  const [isUpdating, setIsUpdating] = useState(false);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [updateSuccess, setUpdateSuccess] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [pendingRepairFile, setPendingRepairFile] = useState<File | null>(null);
  const [repairPhotoPreview, setRepairPhotoPreview] = useState<string | null>(
    null
  );
  const [removeRepairPhoto, setRemoveRepairPhoto] = useState(false);

  const previewUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<UpdateFormInput>({
    resolver: zodResolver(updateSchema),
  });

  const watchedStatus = watch("status");

  const revokePreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  const clearPendingRepairPhoto = useCallback(() => {
    revokePreviewUrl();
    setPendingRepairFile(null);
    setRepairPhotoPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [revokePreviewUrl]);

  // Cleanup preview ObjectURL & success timer saat unmount
  useEffect(() => {
    return () => {
      revokePreviewUrl();
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
    };
  }, [revokePreviewUrl]);

  const fetchLatestReports = useCallback(async (showSpinner = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    if (showSpinner) {
      setIsRefreshing(true);
    }

    try {
      const res = await fetch("/api/reports", {
        method: "GET",
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error("Gagal menyinkronkan daftar laporan");
      }

      const latestReports: ReportItemWithUnit[] = await res.json();
      const incomingNewIds: string[] = [];

      for (const item of latestReports) {
        if (!knownIdsRef.current.has(item.id)) {
          incomingNewIds.push(item.id);
          knownIdsRef.current.add(item.id);
        }
      }

      if (incomingNewIds.length > 0) {
        setNewReportIds((prev) => {
          const next = new Set(prev);
          for (const id of incomingNewIds) {
            next.add(id);
          }
          return next;
        });
      }

      setReports(latestReports);
      setSelectedReport((prev) => {
        if (!prev) return null;
        const fresh = latestReports.find((r) => r.id === prev.id);
        return fresh ?? prev;
      });
      setLastSyncedAt(formatSyncTime(new Date()));
      setSyncError(null);
    } catch (err: unknown) {
      if (showSpinner) {
        setSyncError(
          err instanceof Error
            ? err.message
            : "Gagal menyegarkan data laporan"
        );
      }
    } finally {
      isFetchingRef.current = false;
      if (showSpinner) {
        setIsRefreshing(false);
      }
    }
  }, []);

  // Polling setiap 15 detik, jeda saat tab tidak aktif (document.hidden === true)
  useEffect(() => {
    const intervalId = setInterval(() => {
      if (!document.hidden) {
        void fetchLatestReports(false);
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        void fetchLatestReports(false);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchLatestReports]);

  const handleMarkAllSeen = () => {
    setNewReportIds(new Set());
  };

  const handleOpenDrawer = (report: ReportItemWithUnit) => {
    clearPendingRepairPhoto();
    setRemoveRepairPhoto(false);
    setSelectedReport(report);
    setUpdateSuccess(false);
    setUpdateError(null);
    reset({
      status: report.status,
      repairNote: report.repairNote || "",
    });

    setNewReportIds((prev) => {
      if (!prev.has(report.id)) return prev;
      const next = new Set(prev);
      next.delete(report.id);
      return next;
    });
  };

  const handleCloseDrawer = () => {
    clearPendingRepairPhoto();
    setRemoveRepairPhoto(false);
    setSelectedReport(null);
    setUpdateSuccess(false);
    setUpdateError(null);
  };

  const handleRepairPhotoChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUpdateError(null);

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setUpdateError("Format foto bukti perbaikan harus JPG, PNG, atau WEBP.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    try {
      setIsCompressingPhoto(true);
      const compressedFile = await compressRepairImage(file, 800, 0.75);

      if (compressedFile.size > MAX_COMPRESSED_BYTES) {
        setUpdateError("Ukuran foto setelah kompresi masih melebihi 2 MB.");
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }

      revokePreviewUrl();
      const objectUrl = URL.createObjectURL(compressedFile);
      previewUrlRef.current = objectUrl;
      setPendingRepairFile(compressedFile);
      setRepairPhotoPreview(objectUrl);
      setRemoveRepairPhoto(false);
    } catch (err: unknown) {
      setUpdateError(
        err instanceof Error
          ? err.message
          : "Gagal memproses foto bukti perbaikan"
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleRemoveRepairPhotoClick = () => {
    clearPendingRepairPhoto();
    if (selectedReport?.repairPhotoUrl) {
      setRemoveRepairPhoto(true);
    }
  };

  const handleUndoRemoveRepairPhoto = () => {
    setRemoveRepairPhoto(false);
  };

  const onUpdateSubmit = async (data: UpdateFormInput) => {
    if (!selectedReport) return;

    const hasEffectiveRepairPhoto = Boolean(
      pendingRepairFile || (!removeRepairPhoto && selectedReport.repairPhotoUrl)
    );
    if (data.status === "RESOLVED" && !hasEffectiveRepairPhoto) {
      setUpdateError(
        "Foto bukti hasil perbaikan wajib diunggah sebelum mengubah status menjadi Selesai."
      );
      return;
    }

    try {
      setIsUpdating(true);
      setUpdateError(null);

      const formData = new FormData();
      formData.append("status", data.status);
      formData.append("repairNote", data.repairNote ?? "");

      if (pendingRepairFile) {
        formData.append("repairPhoto", pendingRepairFile);
      } else if (removeRepairPhoto) {
        formData.append("removeRepairPhoto", "true");
      }

      const res = await fetch(`/api/reports/${selectedReport.id}`, {
        method: "PATCH",
        body: formData,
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
      clearPendingRepairPhoto();
      setRemoveRepairPhoto(false);
      setUpdateSuccess(true);

      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
      successTimerRef.current = setTimeout(() => {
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

  const activeRepairPhotoSrc =
    repairPhotoPreview ??
    (removeRepairPhoto ? null : selectedReport?.repairPhotoUrl ?? null);

  return (
    <div className="space-y-4">
      {/* Banner Notifikasi Tiket Laporan Baru */}
      {newReportIds.size > 0 && (
        <div
          role="status"
          className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-ui text-blue-900"
        >
          <div className="flex items-center gap-2 font-medium">
            <BellRing className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              <strong>{newReportIds.size}</strong> laporan kerusakan baru masuk
              sejak halaman ini dibuka.
            </span>
          </div>
          <button
            type="button"
            onClick={handleMarkAllSeen}
            className="px-3 py-1.5 text-xs font-medium text-blue-800 bg-white border border-blue-300 rounded-lg hover:bg-blue-100 transition-colors cursor-pointer"
          >
            Tandai semua sudah dilihat
          </button>
        </div>
      )}

      {/* 1. Baris Filter, Search & Sync Controls */}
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

        {/* Counter Info + Auto-Refresh Status & Tombol Manual Refresh */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-3">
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

          <div className="flex items-center gap-2.5">
            {syncError ? (
              <span className="text-red-600 font-medium">{syncError}</span>
            ) : (
              <span className="text-slate-400">
                {lastSyncedAt
                  ? `Sync terakhir: ${lastSyncedAt} (auto 15 dtk)`
                  : "Auto-refresh aktif (15 dtk)"}
              </span>
            )}
            <button
              type="button"
              onClick={() => void fetchLatestReports(true)}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>
          </div>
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
                  const isNew = newReportIds.has(report.id);

                  return (
                    <tr
                      key={report.id}
                      onClick={() => handleOpenDrawer(report)}
                      className={`hover:bg-slate-50/80 transition-colors cursor-pointer ${
                        isNew ? "bg-blue-50/50" : ""
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <BlockPlate code={report.unit.blockCode} />
                          {isNew && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-600 text-white">
                              BARU
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-xs text-slate-400">
                          {report.unit.cluster}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="block text-base text-slate-900">
                          {getDamageCategoryLabel(
                            report.category,
                            report.customCategory
                          )}
                        </span>
                        <span className="block text-slate-500">
                          {parseSubIssues(report.subIssues).join(", ")}
                        </span>
                        {(report.photoUrl || report.repairPhotoUrl) && (
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                            {report.photoUrl && (
                              <span className="inline-flex items-center gap-1.5 text-slate-500">
                                <ImageIcon className="w-3.5 h-3.5" />
                                <span>Foto kerusakan</span>
                              </span>
                            )}
                            {report.repairPhotoUrl && (
                              <span className="inline-flex items-center gap-1.5 text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Foto perbaikan</span>
                              </span>
                            )}
                          </div>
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
                  <span>Status, catatan, dan bukti perbaikan tersimpan</span>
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

              {/* Foto Bukti Kerusakan dari Penghuni */}
              {selectedReport.photoUrl && (
                <div>
                  <h4 className="text-ui font-medium text-slate-900 mb-2">
                    Foto kerusakan (penghuni)
                  </h4>
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-950 dark:bg-slate-50 flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={selectedReport.photoUrl}
                      alt="Foto Bukti Kerusakan"
                      className="max-h-72 w-auto object-contain"
                    />
                  </div>
                </div>
              )}

              {/* Form Update Status, Catatan & Foto Bukti Perbaikan */}
              <form
                onSubmit={(e) => {
                  void handleSubmit(onUpdateSubmit)(e);
                }}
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
                    Catatan ini akan tampil di tab Riwayat pada portal QR
                    penghuni.
                  </p>
                </div>

                {/* Upload / Ganti / Hapus Foto Bukti Perbaikan Teknisi */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="repair-photo-input"
                      className="block text-ui font-medium text-slate-900"
                    >
                      {watchedStatus === "RESOLVED"
                        ? "Foto hasil perbaikan (wajib untuk Selesai)"
                        : "Foto hasil perbaikan (wajib saat Selesai)"}
                    </label>
                    {pendingRepairFile && (
                      <span className="text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                        Siap diunggah
                      </span>
                    )}
                  </div>

                  <input
                    ref={fileInputRef}
                    id="repair-photo-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleRepairPhotoChange}
                    className="hidden"
                  />

                  {activeRepairPhotoSrc ? (
                    <div className="space-y-2">
                      <div className="border border-emerald-200 rounded-xl overflow-hidden bg-slate-950 dark:bg-slate-50 flex items-center justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={activeRepairPhotoSrc}
                          alt="Foto Bukti Hasil Perbaikan"
                          className="max-h-60 w-auto object-contain"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isCompressingPhoto || isUpdating}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Ganti foto</span>
                        </button>
                        <button
                          type="button"
                          disabled={isCompressingPhoto || isUpdating}
                          onClick={handleRemoveRepairPhotoClick}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>
                            {pendingRepairFile
                              ? "Batal pilih foto"
                              : "Hapus foto"}
                          </span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={isCompressingPhoto || isUpdating}
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full py-5 px-4 border-2 border-dashed border-slate-300 hover:border-slate-500 rounded-xl bg-slate-50 hover:bg-slate-100/70 transition-colors flex flex-col items-center justify-center gap-1.5 text-slate-600 cursor-pointer disabled:opacity-50"
                      >
                        {isCompressingPhoto ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin text-slate-600" />
                            <span className="text-xs font-medium">
                              Mengompresi foto...
                            </span>
                          </>
                        ) : (
                          <>
                            <Camera className="w-5 h-5 text-slate-500" />
                            <span className="text-ui font-medium text-slate-800">
                              Unggah foto hasil perbaikan
                            </span>
                            <span className="text-xs text-slate-400">
                              JPG, PNG, atau WEBP &bull; otomatis dikompresi
                              (maks 800px)
                            </span>
                          </>
                        )}
                      </button>

                      {removeRepairPhoto && selectedReport.repairPhotoUrl && (
                        <div className="flex items-center justify-between p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                          <span>
                            Foto hasil perbaikan akan dihapus saat disimpan.
                          </span>
                          <button
                            type="button"
                            onClick={handleUndoRemoveRepairPhoto}
                            className="font-medium underline hover:text-amber-950 cursor-pointer"
                          >
                            Batalkan
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <p className="text-xs text-slate-400">
                    Foto ini akan tampil di portal QR penghuni sebagai bukti
                    hasil perbaikan teknisi.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isUpdating || isCompressingPhoto}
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
