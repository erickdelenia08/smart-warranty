"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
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
  BellOff,
  Camera,
  Trash2,
  Wrench,
  Lock,
  Info,
  Play,
  Save,
} from "lucide-react";
import StatusLabel from "@/components/dashboard/StatusLabel";
import BlockPlate from "@/components/ui/BlockPlate";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { parseSubIssues } from "@/lib/sub-issues";

const POLL_INTERVAL_MS = 15_000;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_COMPRESSED_BYTES = 2 * 1024 * 1024;
const TECHNICIAN_STORAGE_KEY = "smart-warranty:technician-name";

export interface ReportItemWithUnit {
  id: string;
  unitId: string;
  category: DamageCategory;
  customCategory?: string | null;
  subIssues: string;
  description: string | null;
  /** Daftar hanya membawa penanda; isi foto dimuat saat drawer dibuka */
  hasPhoto: boolean;
  hasRepairPhoto: boolean;
  updatedAt: string | Date;
  reporterWa: string | null;
  serviceType: ServiceType;
  status: ReportStatus;
  technicianName: string | null;
  repairNote: string | null;
  createdAt: string | Date;
  sensorHint?: string | null;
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
  initialStatusFilter?: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function readStoredTechnicianName(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(TECHNICIAN_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

function persistTechnicianName(name: string): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = name.trim();
    if (trimmed) {
      window.localStorage.setItem(TECHNICIAN_STORAGE_KEY, trimmed);
    }
  } catch {
    // Abaikan jika browser memblokir localStorage
  }
}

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

const VALID_FILTERS = new Set<string>(["ALL", "PENDING", "IN_PROGRESS", "RESOLVED"]);

export default function ReportsTableManager({
  initialReports,
  initialStatusFilter = "ALL",
}: ReportsTableManagerProps) {
  const [reports, setReports] = useState<ReportItemWithUnit[]>(initialReports);
  const [selectedReport, setSelectedReport] =
    useState<ReportItemWithUnit | null>(null);

  // Auto-refresh & deteksi laporan baru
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

  // Filter state (tanpa filter layanan/Home Care)
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>(() =>
    VALID_FILTERS.has(initialStatusFilter) ? initialStatusFilter : "ALL"
  );

  // Notifikasi Web Push Staff state
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  // Drawer form & foto perbaikan state
  const [technicianNameInput, setTechnicianNameInput] = useState("");
  const [repairNoteInput, setRepairNoteInput] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [updateSuccessMessage, setUpdateSuccessMessage] = useState<
    string | null
  >(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [pendingRepairFile, setPendingRepairFile] = useState<File | null>(null);
  const [repairPhotoPreview, setRepairPhotoPreview] = useState<string | null>(
    null
  );
  const [removeRepairPhoto, setRemoveRepairPhoto] = useState(false);

  const previewUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const revokePreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  // Foto penuh laporan yang sedang dibuka (tidak ikut polling daftar)
  const [photoDetail, setPhotoDetail] = useState<{
    id: string;
    photoUrl: string | null;
    repairPhotoUrl: string | null;
    failed: boolean;
  } | null>(null);
  const [photoReloadKey, setPhotoReloadKey] = useState(0);
  const [isResolveConfirmOpen, setIsResolveConfirmOpen] = useState(false);
  const closeResolveConfirm = useCallback(
    () => setIsResolveConfirmOpen(false),
    []
  );

  const selectedId = selectedReport?.id;
  const selectedUpdatedAt = selectedReport
    ? new Date(selectedReport.updatedAt).getTime()
    : 0;

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    const loadPhotos = async () => {
      try {
        const res = await fetch(`/api/reports/${selectedId}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Gagal memuat foto");
        const json = (await res.json()) as {
          photoUrl: string | null;
          repairPhotoUrl: string | null;
        };
        if (!cancelled) {
          setPhotoDetail({
            id: selectedId,
            photoUrl: json.photoUrl,
            repairPhotoUrl: json.repairPhotoUrl,
            failed: false,
          });
        }
      } catch {
        if (!cancelled) {
          // Pertahankan foto yang sudah tampil jika hanya penyegaran yang gagal
          setPhotoDetail((prev) =>
            prev?.id === selectedId && !prev.failed
              ? prev
              : {
                  id: selectedId,
                  photoUrl: null,
                  repairPhotoUrl: null,
                  failed: true,
                }
          );
        }
      }
    };
    void loadPhotos();
    return () => {
      cancelled = true;
    };
  }, [selectedId, selectedUpdatedAt, photoReloadKey]);

  const clearPendingRepairPhoto = useCallback(() => {
    revokePreviewUrl();
    setPendingRepairFile(null);
    setRepairPhotoPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [revokePreviewUrl]);

  // Cleanup preview ObjectURL & timer saat unmount
  useEffect(() => {
    return () => {
      revokePreviewUrl();
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
    };
  }, [revokePreviewUrl]);

  // Cek status langganan notifikasi push staff untuk perangkat ini
  useEffect(() => {
    let cancelled = false;

    const checkStaffPushStatus = async () => {
      try {
        let currentEndpoint = "";
        if (
          typeof window !== "undefined" &&
          "serviceWorker" in navigator &&
          "PushManager" in window
        ) {
          const reg = await navigator.serviceWorker.getRegistration();
          const sub = await reg?.pushManager.getSubscription();
          currentEndpoint = sub?.endpoint ?? "";
        }

        const query = currentEndpoint
          ? `?endpoint=${encodeURIComponent(currentEndpoint)}`
          : "";
        const res = await fetch(`/api/staff/push${query}`, {
          method: "GET",
          cache: "no-store",
        });

        if (!res.ok || cancelled) return;
        const json = (await res.json()) as { subscribed?: boolean };
        if (!cancelled) {
          setPushSubscribed(Boolean(json.subscribed));
        }
      } catch {
        // Non-blocking saat cek awal
      }
    };

    void checkStaffPushStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleEnableStaffPush = async () => {
    setPushFeedback(null);

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setPushFeedback({
        type: "error",
        text: "Notifikasi hanya bisa diaktifkan pada koneksi aman (HTTPS).",
      });
      return;
    }

    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setPushFeedback({
        type: "info",
        text: "Browser perangkat ini belum mendukung notifikasi push. Jika memakai iPhone, simpan halaman ke Layar Utama terlebih dahulu.",
      });
      return;
    }

    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
    if (!vapidKey) {
      setPushFeedback({
        type: "error",
        text: "Kunci notifikasi server belum dikonfigurasi. Hubungi admin sistem.",
      });
      return;
    }

    try {
      setPushLoading(true);
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPushFeedback({
          type: "error",
          text: "Izin notifikasi belum disetujui. Aktifkan izin notifikasi di pengaturan browser lalu coba lagi.",
        });
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      const existingSub = await registration.pushManager.getSubscription();
      if (existingSub) {
        await existingSub.unsubscribe().catch(() => {});
      }

      const keyBytes = urlBase64ToUint8Array(vapidKey);
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes.buffer as ArrayBuffer,
      });

      const subJson = subscription.toJSON();
      const res = await fetch("/api/staff/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal mengaktifkan notifikasi.");
      }

      setPushSubscribed(true);
      setPushFeedback({
        type: "success",
        text: "Notifikasi laporan baru aktif. Perangkat ini akan langsung menerima pemberitahuan saat ada laporan masuk.",
      });
    } catch (err: unknown) {
      setPushFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Belum berhasil mengaktifkan notifikasi.",
      });
    } finally {
      setPushLoading(false);
    }
  };

  const handleDisableStaffPush = async () => {
    setPushFeedback(null);
    try {
      setPushLoading(true);
      let endpoint: string | undefined;

      if (typeof window !== "undefined" && "serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        endpoint = sub?.endpoint;
        await sub?.unsubscribe().catch(() => {});
      }

      const res = await fetch("/api/staff/push", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(endpoint ? { endpoint } : {}),
      });

      if (!res.ok) {
        throw new Error("Gagal menonaktifkan notifikasi.");
      }

      setPushSubscribed(false);
      setPushFeedback({
        type: "info",
        text: "Notifikasi laporan baru di perangkat ini telah dimatikan.",
      });
    } catch (err: unknown) {
      setPushFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal menonaktifkan notifikasi.",
      });
    } finally {
      setPushLoading(false);
    }
  };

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

  // Polling setiap 15 detik, jeda saat tab tidak aktif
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
    setIsResolveConfirmOpen(false);
    setSelectedReport(report);
    setUpdateSuccessMessage(null);
    setUpdateError(null);

    const storedTechName = readStoredTechnicianName();
    setTechnicianNameInput(report.technicianName?.trim() || storedTechName);
    setRepairNoteInput(report.repairNote || "");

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
    setIsResolveConfirmOpen(false);
    setSelectedReport(null);
    setUpdateSuccessMessage(null);
    setUpdateError(null);
  };

  const handleRepairPhotoChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUpdateError(null);

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setUpdateError("Format foto hasil perbaikan harus JPG, PNG, atau WEBP.");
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
          : "Gagal memproses foto hasil perbaikan"
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleRemoveRepairPhotoClick = () => {
    clearPendingRepairPhoto();
    if (selectedReport?.hasRepairPhoto) {
      setRemoveRepairPhoto(true);
    }
  };

  const handleUndoRemoveRepairPhoto = () => {
    setRemoveRepairPhoto(false);
  };

  const submitStageUpdate = async (
    targetStatus: ReportStatus,
    successText: string
  ) => {
    if (!selectedReport || isUpdating) return;

    const trimmedTech = technicianNameInput.trim();
    const hasPhoto = Boolean(
      pendingRepairFile ||
        (!removeRepairPhoto && selectedReport.hasRepairPhoto)
    );

    if (targetStatus === ReportStatus.IN_PROGRESS && trimmedTech.length === 0) {
      setUpdateError(
        "Nama teknisi atau tukang wajib diisi terlebih dahulu."
      );
      return;
    }

    if (targetStatus === ReportStatus.RESOLVED) {
      if (trimmedTech.length === 0) {
        setUpdateError(
          "Nama teknisi atau tukang wajib diisi sebelum menandai selesai."
        );
        return;
      }
      if (!hasPhoto) {
        setUpdateError(
          "Unggah foto hasil perbaikan terlebih dahulu sebelum menandai laporan selesai."
        );
        return;
      }
    }

    // Selesai bersifat permanen: minta konfirmasi dulu
    if (targetStatus === ReportStatus.RESOLVED && !isResolveConfirmOpen) {
      setUpdateError(null);
      setIsResolveConfirmOpen(true);
      return;
    }
    setIsResolveConfirmOpen(false);

    try {
      setIsUpdating(true);
      setUpdateError(null);
      setUpdateSuccessMessage(null);

      const formData = new FormData();
      formData.append("status", targetStatus);
      formData.append("technicianName", trimmedTech);

      if (selectedReport.status === ReportStatus.IN_PROGRESS) {
        formData.append("repairNote", repairNoteInput);
        if (pendingRepairFile) {
          formData.append("repairPhoto", pendingRepairFile);
        } else if (removeRepairPhoto) {
          formData.append("removeRepairPhoto", "true");
        }
      }

      const res = await fetch(`/api/reports/${selectedReport.id}`, {
        method: "PATCH",
        body: formData,
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errJson.error || "Gagal menyimpan perubahan laporan");
      }

      const updatedReport: ReportItemWithUnit & {
        photoUrl: string | null;
        repairPhotoUrl: string | null;
      } = await res.json();
      setPhotoDetail({
        id: updatedReport.id,
        photoUrl: updatedReport.photoUrl,
        repairPhotoUrl: updatedReport.repairPhotoUrl,
        failed: false,
      });

      if (trimmedTech) {
        persistTechnicianName(trimmedTech);
      }

      setReports((prev) =>
        prev.map((r) => (r.id === updatedReport.id ? updatedReport : r))
      );
      setSelectedReport(updatedReport);
      setTechnicianNameInput(updatedReport.technicianName || trimmedTech);
      setRepairNoteInput(updatedReport.repairNote || "");
      clearPendingRepairPhoto();
      setRemoveRepairPhoto(false);
      setUpdateSuccessMessage(successText);

      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
      successTimerRef.current = setTimeout(() => {
        setUpdateSuccessMessage(null);
      }, 4500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kendala teknis";
      setUpdateError(msg);
    } finally {
      setIsUpdating(false);
    }
  };

  // Filter logic (tanpa filter layanan/Home Care)
  const filteredReports = reports.filter((r) => {
    if (categoryFilter !== "ALL" && r.category !== categoryFilter) return false;
    if (statusFilter !== "ALL" && r.status !== statusFilter) return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      const matchBlock = r.unit.blockCode.toLowerCase().includes(q);
      const matchCluster = r.unit.cluster.toLowerCase().includes(q);
      const matchDesc = r.description?.toLowerCase().includes(q) || false;
      const matchIssues = r.subIssues.toLowerCase().includes(q);
      const matchWa = r.reporterWa?.toLowerCase().includes(q) || false;
      const matchTech = r.technicianName?.toLowerCase().includes(q) || false;
      if (
        !matchBlock &&
        !matchCluster &&
        !matchDesc &&
        !matchIssues &&
        !matchWa &&
        !matchTech
      ) {
        return false;
      }
    }

    return true;
  });

  const currentPhotos =
    photoDetail && photoDetail.id === selectedReport?.id ? photoDetail : null;
  const activeRepairPhotoSrc =
    repairPhotoPreview ??
    (removeRepairPhoto ? null : currentPhotos?.repairPhotoUrl ?? null);
  const isRepairPhotoLoading = Boolean(
    !activeRepairPhotoSrc &&
      !removeRepairPhoto &&
      selectedReport?.hasRepairPhoto &&
      !currentPhotos
  );

  return (
    <div className="space-y-4">
      {/* Banner Notifikasi Laporan Baru Masuk */}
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

      {/* Bar Notifikasi Web Push Staff */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div
            className={`p-2 rounded-lg shrink-0 ${
              pushSubscribed
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-slate-100 text-slate-600 border border-slate-200"
            }`}
          >
            {pushSubscribed ? (
              <BellRing className="w-4 h-4" />
            ) : (
              <BellOff className="w-4 h-4" />
            )}
          </div>
          <div>
            <p className="text-ui font-medium text-slate-900">
              {pushSubscribed
                ? "Notifikasi laporan baru aktif di perangkat ini"
                : "Pemberitahuan laporan baru di HP / browser"}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {pushSubscribed
                ? "Anda akan langsung mendapat pemberitahuan saat penghuni mengirim laporan kerusakan baru."
                : "Aktifkan agar Anda langsung tahu begitu ada laporan kerusakan masuk dari penghuni."}
            </p>
          </div>
        </div>

        <div className="shrink-0">
          {pushSubscribed ? (
            <button
              type="button"
              disabled={pushLoading}
              onClick={() => void handleDisableStaffPush()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3.5 py-2 text-ui font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {pushLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <BellOff className="w-4 h-4 text-slate-500" />
              )}
              <span>Matikan Notifikasi</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={pushLoading}
              onClick={() => void handleEnableStaffPush()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-ui font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {pushLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <BellRing className="w-4 h-4" />
              )}
              <span>Aktifkan Notifikasi Laporan Baru</span>
            </button>
          )}
        </div>
      </div>

      {pushFeedback && (
        <div
          role={pushFeedback.type === "error" ? "alert" : "status"}
          className={`p-3 rounded-xl border text-ui flex items-start justify-between gap-3 ${
            pushFeedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : pushFeedback.type === "error"
              ? "bg-red-50 border-red-200 text-red-800"
              : "bg-slate-50 border-slate-200 text-slate-700"
          }`}
        >
          <span>{pushFeedback.text}</span>
          <button
            type="button"
            onClick={() => setPushFeedback(null)}
            aria-label="Tutup pesan notifikasi"
            className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. Baris Filter, Search & Sync Controls */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Input Pencarian */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari blok, keluhan, teknisi, atau WA"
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
              aria-label="Filter kategori kerusakan"
              className="w-full py-2 px-3 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-700 cursor-pointer"
            >
              <option value="ALL">Semua bagian rumah</option>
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
              aria-label="Filter status pengerjaan"
              className="w-full py-2 px-3 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-700 cursor-pointer"
            >
              <option value="ALL">Semua status</option>
              <option value="PENDING">Menunggu</option>
              <option value="IN_PROGRESS">Diproses</option>
              <option value="RESOLVED">Selesai</option>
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
            {(search || categoryFilter !== "ALL" || statusFilter !== "ALL") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("ALL");
                  setStatusFilter("ALL");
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
                  ? `Diperbarui: ${lastSyncedAt} (otomatis 15 dtk)`
                  : "Pembaruan otomatis aktif (15 dtk)"}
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
              <span>Muat ulang</span>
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
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Masuk</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-ui text-slate-700">
              {filteredReports.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    Tidak ada laporan yang cocok
                  </td>
                </tr>
              ) : (
                filteredReports.map((report) => {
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
                        {(report.hasPhoto || report.hasRepairPhoto) && (
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                            {report.hasPhoto && (
                              <span className="inline-flex items-center gap-1.5 text-slate-500">
                                <ImageIcon className="w-3.5 h-3.5" />
                                <span>Foto kerusakan</span>
                              </span>
                            )}
                            {report.hasRepairPhoto && (
                              <span className="inline-flex items-center gap-1.5 text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Foto perbaikan</span>
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusLabel status={report.status} />
                        {report.technicianName && (
                          <div className="mt-1 text-xs text-slate-500">
                            Teknisi: {report.technicianName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-500">
                        {new Date(report.createdAt).toLocaleDateString(
                          "id-ID",
                          {
                            day: "numeric",
                            month: "short",
                          }
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDrawer(report);
                          }}
                          className="px-4 h-10 text-ui font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          {report.status === ReportStatus.RESOLVED
                            ? "Lihat"
                            : "Tinjau"}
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

      {/* 3. Side Drawer Detail & Pengerjaan 1-Arah */}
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
                <div className="flex items-center gap-2.5">
                  <h3 className="text-base font-medium text-slate-900">
                    Laporan #{selectedReport.id.slice(-6).toUpperCase()}
                  </h3>
                  <StatusLabel status={selectedReport.status} />
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Masuk pada{" "}
                  {new Date(selectedReport.createdAt).toLocaleDateString(
                    "id-ID",
                    {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCloseDrawer}
                aria-label="Tutup panel detail laporan"
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Konten Drawer (Scrollable) */}
            <div className="flex-1 p-5 space-y-5 overflow-y-auto">
              {updateSuccessMessage && (
                <div
                  role="status"
                  className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-ui flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{updateSuccessMessage}</span>
                </div>
              )}

              {updateError && (
                <div
                  role="alert"
                  className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 text-ui flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{updateError}</span>
                </div>
              )}

              {/* Kotak Info Sensor Bahasa Awam (HANYA muncul jika unit punya sensor & tidak normal) */}
              {selectedReport.sensorHint && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-ui text-amber-950 flex items-start gap-2.5 leading-relaxed">
                  <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>{selectedReport.sensorHint}</span>
                </div>
              )}

              {/* Info Unit & Pelapor */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">
                    Unit rumah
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
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-ui text-slate-600">
                      WA: <strong>{selectedReport.reporterWa}</strong>
                    </span>
                    <a
                      href={`https://wa.me/${selectedReport.reporterWa.replace(
                        /[^0-9]/g,
                        ""
                      )}?text=${encodeURIComponent(
                        `Halo, kami dari tim teknisi pengembang properti terkait laporan kerusakan unit ${selectedReport.unit.blockCode} (${getDamageCategoryLabel(
                          selectedReport.category,
                          selectedReport.customCategory
                        )}). Kami ingin mengonfirmasi jadwal pengecekan/perbaikan.`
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
                  Bagian rumah &amp; keluhan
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
              {selectedReport.hasPhoto && (
                <div>
                  <h4 className="text-ui font-medium text-slate-900 mb-2">
                    Foto kerusakan dari penghuni
                  </h4>
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-950 dark:bg-slate-50 flex items-center justify-center">
                    {currentPhotos?.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={currentPhotos.photoUrl}
                        alt="Foto Bukti Kerusakan"
                        className="max-h-72 w-auto object-contain"
                      />
                    ) : currentPhotos?.failed ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoDetail(null);
                          setPhotoReloadKey((k) => k + 1);
                        }}
                        className="w-full py-6 text-xs font-medium text-slate-600 bg-slate-50 underline cursor-pointer"
                      >
                        Foto gagal dimuat. Coba lagi
                      </button>
                    ) : (
                      <span className="w-full py-6 flex items-center justify-center gap-2 text-xs text-slate-600 bg-slate-50">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Memuat foto...
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* === AREA AKSI 1-ARAH BERDASARKAN TAHAP LAPORAN === */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                {selectedReport.status === ReportStatus.PENDING && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-ui font-medium text-slate-900">
                      <Wrench className="w-4 h-4 text-amber-600" />
                      <span>Langkah 1: Mulai kerjakan perbaikan</span>
                    </div>

                    <div>
                      <label
                        htmlFor="technician-name-pending"
                        className="block text-ui font-medium text-slate-800 mb-1.5"
                      >
                        Nama Teknisi / Tukang <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="technician-name-pending"
                        type="text"
                        maxLength={100}
                        value={technicianNameInput}
                        onChange={(e) => {
                          setTechnicianNameInput(e.target.value);
                          if (updateError) setUpdateError(null);
                        }}
                        placeholder="Contoh: Pak Slamet / Agus"
                        disabled={isUpdating}
                        className="w-full px-3 py-2.5 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-900 placeholder:text-slate-400"
                      />
                      <p className="mt-1.5 text-xs text-slate-500">
                        Nama akan tersimpan otomatis di perangkat ini untuk laporan berikutnya.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() =>
                        void submitStageUpdate(
                          ReportStatus.IN_PROGRESS,
                          "Laporan sekarang sedang dikerjakan. Penghuni sudah diberi kabar."
                        )
                      }
                      className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white text-base font-medium rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:bg-slate-400"
                    >
                      {isUpdating ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Memproses...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4" />
                          <span>Mulai Kerjakan</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {selectedReport.status === ReportStatus.IN_PROGRESS && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-ui font-medium text-slate-900">
                      <Wrench className="w-4 h-4 text-blue-600" />
                      <span>Langkah 2: Catatan &amp; bukti selesai</span>
                    </div>

                    {/* Nama Teknisi */}
                    <div>
                      <label
                        htmlFor="technician-name-progress"
                        className="block text-ui font-medium text-slate-800 mb-1.5"
                      >
                        Nama Teknisi / Tukang <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="technician-name-progress"
                        type="text"
                        maxLength={100}
                        value={technicianNameInput}
                        onChange={(e) => {
                          setTechnicianNameInput(e.target.value);
                          if (updateError) setUpdateError(null);
                        }}
                        placeholder="Contoh: Pak Slamet / Agus"
                        disabled={isUpdating}
                        className="w-full px-3 py-2.5 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-900 placeholder:text-slate-400"
                      />
                    </div>

                    {/* Catatan Perbaikan (opsional) */}
                    <div>
                      <label
                        htmlFor="repair-note-input"
                        className="block text-ui font-medium text-slate-800 mb-1.5"
                      >
                        Catatan perbaikan (opsional)
                      </label>
                      <textarea
                        id="repair-note-input"
                        rows={3}
                        value={repairNoteInput}
                        onChange={(e) => setRepairNoteInput(e.target.value)}
                        disabled={isUpdating}
                        placeholder="Tuliskan tindakan yang dilakukan (misal: nat keramik sudah ditambal dan dak diberi lapisan anti-bocor)..."
                        className="w-full p-3 text-ui bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-800 resize-none placeholder:text-slate-400"
                      />
                      <p className="mt-1 text-xs text-slate-500">
                        Catatan ini akan tampil di riwayat laporan penghuni.
                      </p>
                    </div>

                    {/* Upload Foto Hasil Perbaikan (wajib untuk Tandai Selesai) */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="repair-photo-input"
                          className="block text-ui font-medium text-slate-800"
                        >
                          Foto hasil perbaikan{" "}
                          <span className="text-red-600">(wajib untuk Selesai)</span>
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

                      {isRepairPhotoLoading ? (
                        <p className="py-4 text-center text-xs text-slate-500">
                          Memuat foto hasil perbaikan...
                        </p>
                      ) : activeRepairPhotoSrc ? (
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
                                </span>
                              </>
                            )}
                          </button>

                          {removeRepairPhoto &&
                            selectedReport.hasRepairPhoto && (
                              <div className="flex items-center justify-between p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                                <span>
                                  Foto hasil perbaikan akan dihapus saat catatan
                                  disimpan.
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
                    </div>

                    {/* Tombol Aksi Tahap IN_PROGRESS */}
                    <div className="pt-2 space-y-2.5">
                      <button
                        type="button"
                        disabled={isUpdating || isCompressingPhoto}
                        onClick={() =>
                          void submitStageUpdate(
                            ReportStatus.RESOLVED,
                            "Perbaikan ditandai selesai dan data laporan telah dikunci."
                          )
                        }
                        className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-base font-medium rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:bg-emerald-300"
                      >
                        {isUpdating ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Menyimpan...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-5 h-5" />
                            <span>Tandai Selesai</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isUpdating || isCompressingPhoto}
                        onClick={() =>
                          void submitStageUpdate(
                            ReportStatus.IN_PROGRESS,
                            "Catatan perbaikan berhasil disimpan."
                          )
                        }
                        className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-ui font-medium rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <Save className="w-4 h-4 text-slate-600" />
                        <span>Simpan Catatan</span>
                      </button>
                    </div>
                  </div>
                )}

                {selectedReport.status === ReportStatus.RESOLVED && (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-emerald-900 text-ui font-medium">
                      <Lock className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        Laporan selesai &mdash; data perbaikan sudah terkunci
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-ui">
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          Teknisi / Tukang
                        </p>
                        <p className="text-slate-900 font-medium mt-0.5">
                          {selectedReport.technicianName || "-"}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-200">
                        <p className="text-xs font-medium text-slate-500">
                          Catatan perbaikan
                        </p>
                        <p className="text-slate-700 mt-0.5 leading-relaxed">
                          {selectedReport.repairNote ||
                            "Tidak ada catatan perbaikan."}
                        </p>
                      </div>

                      {selectedReport.hasRepairPhoto && (
                        <div className="pt-3 border-t border-slate-200">
                          <p className="text-xs font-medium text-slate-500 mb-2">
                            Foto hasil perbaikan
                          </p>
                          <div className="border border-emerald-200 rounded-xl overflow-hidden bg-slate-950 dark:bg-slate-50 flex items-center justify-center">
                            {currentPhotos?.repairPhotoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={currentPhotos.repairPhotoUrl}
                                alt="Foto Hasil Perbaikan"
                                className="max-h-64 w-auto object-contain"
                              />
                            ) : currentPhotos?.failed ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setPhotoDetail(null);
                                  setPhotoReloadKey((k) => k + 1);
                                }}
                                className="w-full py-6 text-xs font-medium text-slate-600 bg-slate-50 underline cursor-pointer"
                              >
                                Foto gagal dimuat. Coba lagi
                              </button>
                            ) : (
                              <span className="w-full py-6 flex items-center justify-center gap-2 text-xs text-slate-600 bg-slate-50">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Memuat foto...
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Konfirmasi sebelum laporan dikunci sebagai Selesai */}
      {isResolveConfirmOpen && selectedReport && (
        <ConfirmDialog
          title={`Tandai selesai Blok ${selectedReport.unit.blockCode}?`}
          onClose={closeResolveConfirm}
          actions={
            <button
              type="button"
              onClick={() =>
                void submitStageUpdate(
                  ReportStatus.RESOLVED,
                  "Perbaikan ditandai selesai dan data laporan telah dikunci."
                )
              }
              className="px-4 py-2 text-ui font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
            >
              Ya, tandai selesai
            </button>
          }
        >
          <p>
            Teknisi: <strong>{technicianNameInput.trim()}</strong>
          </p>
          {activeRepairPhotoSrc && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeRepairPhotoSrc}
              alt="Foto bukti yang akan disimpan"
              className="max-h-40 mx-auto rounded-lg object-contain"
            />
          )}
          <p>Setelah selesai, laporan tidak bisa diubah lagi.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
