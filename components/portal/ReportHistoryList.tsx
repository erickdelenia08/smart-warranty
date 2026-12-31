"use client";

import React, { useState } from "react";
import {
  DamageCategory,
  ReportStatus,
  ServiceType,
} from "@/generated/prisma/enums";
import { getDamageCategoryLabel } from "@/lib/constants";
import {
  BrickWall,
  Grid,
  DoorClosed,
  PanelTop,
  AppWindow,
  Droplets,
  PlusCircle,
  Clock,
  Wrench,
  CheckCircle2,
  AlertCircle,
  FileText,
  X,
  ExternalLink,
} from "lucide-react";

const CATEGORY_ICONS: Record<
  DamageCategory,
  React.ComponentType<{ className?: string }>
> = {
  DINDING: BrickWall,
  LANTAI: Grid,
  PINTU: DoorClosed,
  PLAFON: PanelTop,
  JENDELA: AppWindow,
  SANITASI: Droplets,
  LAINNYA: PlusCircle,
};

export interface ReportItem {
  id: string;
  category: DamageCategory;
  customCategory?: string | null;
  subIssues: string;
  description: string | null;
  photoUrl: string | null;
  repairPhotoUrl?: string | null;
  serviceType: ServiceType;
  status: ReportStatus;
  repairNote: string | null;
  createdAt: string | Date;
}

interface ActivePhotoModalState {
  url: string;
  label: string;
}

interface ReportHistoryListProps {
  reports: ReportItem[];
  onLaporBaruClick?: () => void;
}

function formatDate(dateInput: string | Date): string {
  const date = new Date(dateInput);
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ReportHistoryList({
  reports,
  onLaporBaruClick,
}: ReportHistoryListProps) {
  const [activePhotoModal, setActivePhotoModal] =
    useState<ActivePhotoModalState | null>(null);

  if (reports.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-xs">
        <FileText className="w-9 h-9 text-slate-300 mx-auto mb-3" aria-hidden="true" />
        <h3 className="text-base font-bold text-slate-900">
          Belum Ada Riwayat Laporan
        </h3>
        <p className="text-sm text-slate-600 mt-1.5 max-w-sm mx-auto mb-5 leading-relaxed">
          Rumah Anda belum memiliki catatan keluhan atau permintaan perbaikan.
        </p>
        {onLaporBaruClick && (
          <button
            type="button"
            onClick={onLaporBaruClick}
            className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span>Laporkan Kerusakan</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {reports.map((report) => {
        const CategoryIcon = CATEGORY_ICONS[report.category] || FileText;
        const categoryLabel = getDamageCategoryLabel(
          report.category,
          report.customCategory
        );

        const statusConfig = {
          PENDING: {
            label: "Menunggu",
            bg: "bg-red-50 text-red-800 border-red-200",
            icon: AlertCircle,
          },
          IN_PROGRESS: {
            label: "Diproses",
            bg: "bg-amber-50 text-amber-800 border-amber-200",
            icon: Clock,
          },
          RESOLVED: {
            label: "Selesai",
            bg: "bg-emerald-50 text-emerald-800 border-emerald-200",
            icon: CheckCircle2,
          },
        }[report.status];

        const StatusIcon = statusConfig.icon;
        const isWarranty = report.serviceType === "WARRANTY";

        const chips = report.subIssues
          ? report.subIssues.split(",").map((s) => s.trim()).filter(Boolean)
          : [];

        return (
          <div
            key={report.id}
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-3.5"
          >
            {/* Header Tiket: Kategori & Status Badges */}
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-slate-100 text-slate-700 rounded-xl shrink-0">
                  <CategoryIcon className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-slate-900 leading-snug">
                    {categoryLabel}
                  </h4>
                  <span className="text-xs text-slate-500">
                    {formatDate(report.createdAt)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                    isWarranty
                      ? "bg-blue-50 text-blue-800 border-blue-200"
                      : "bg-purple-50 text-purple-800 border-purple-200"
                  }`}
                >
                  {isWarranty ? "Klaim Garansi" : "Perawatan Mandiri"}
                </span>

                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full border ${statusConfig.bg}`}
                >
                  <StatusIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{statusConfig.label}</span>
                </span>
              </div>
            </div>

            {/* Gejala Kerusakan */}
            {chips.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-0.5">
                {chips.map((chip, idx) => (
                  <span
                    key={idx}
                    className="inline-block text-sm font-medium bg-slate-100 text-slate-800 px-3 py-1 rounded-lg"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            )}

            {/* Deskripsi Laporan jika ada */}
            {report.description && (
              <p className="text-sm text-slate-700 bg-slate-50 p-3.5 rounded-xl border border-slate-100 leading-relaxed">
                {report.description}
              </p>
            )}

            {/* Thumbnail Foto Kerusakan Awal dari Penghuni jika ada */}
            {report.photoUrl && (
              <div className="pt-0.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Foto Kerusakan Awal
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setActivePhotoModal({
                      url: report.photoUrl!,
                      label: "Foto Bukti Laporan Kerusakan",
                    })
                  }
                  className="group relative inline-flex items-center gap-3 text-sm font-medium text-slate-800 hover:text-slate-950 cursor-pointer"
                >
                  <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={report.photoUrl}
                      alt="Foto bukti kerusakan"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>
                  <div className="text-left">
                    <span className="block text-sm text-slate-900 font-semibold group-hover:underline">
                      Lihat Foto Kerusakan
                    </span>
                    <span className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      Ketuk untuk memperbesar{" "}
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </span>
                  </div>
                </button>
              </div>
            )}

            {/* Kotak Catatan & Foto Hasil Perbaikan Teknisi bila sudah diisi */}
            {(report.repairNote || report.repairPhotoUrl) && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-950 text-sm space-y-3">
                {report.repairNote && (
                  <div>
                    <div className="flex items-center gap-1.5 font-bold mb-1 text-emerald-900">
                      <Wrench className="w-4 h-4" aria-hidden="true" />
                      <span>Catatan Tindakan Teknisi:</span>
                    </div>
                    <p className="leading-relaxed text-emerald-950 font-normal">
                      {report.repairNote}
                    </p>
                  </div>
                )}

                {report.repairPhotoUrl && (
                  <div
                    className={
                      report.repairNote
                        ? "pt-2.5 border-t border-emerald-200/80"
                        : ""
                    }
                  >
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-emerald-800 mb-1.5">
                      Foto Hasil Perbaikan Teknisi
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setActivePhotoModal({
                          url: report.repairPhotoUrl!,
                          label: "Foto Hasil Perbaikan Teknisi",
                        })
                      }
                      className="group relative inline-flex items-center gap-3 text-sm font-medium text-emerald-950 hover:text-emerald-900 cursor-pointer"
                    >
                      <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-emerald-300 bg-white shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={report.repairPhotoUrl}
                          alt="Foto hasil perbaikan teknisi"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </div>
                      <div className="text-left">
                        <span className="block text-sm text-emerald-950 font-semibold group-hover:underline">
                          Lihat Foto Hasil Perbaikan
                        </span>
                        <span className="text-xs text-emerald-800 flex items-center gap-1 mt-0.5">
                          Ketuk untuk memperbesar{" "}
                          <ExternalLink
                            className="w-3 h-3"
                            aria-hidden="true"
                          />
                        </span>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Modal Pratinjau Foto Penuh */}
      {activePhotoModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setActivePhotoModal(null)}
        >
          <div
            className="relative max-w-md w-full bg-white rounded-2xl overflow-hidden shadow-2xl p-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActivePhotoModal(null)}
              aria-label="Tutup foto"
              className="absolute top-3.5 right-3.5 min-w-10 min-h-10 p-2 bg-black/65 text-white hover:bg-black/85 rounded-full transition-colors cursor-pointer z-10 flex items-center justify-center"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="relative max-h-[75vh] flex items-center justify-center bg-black rounded-xl overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhotoModal.url}
                alt={activePhotoModal.label}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
            <div className="p-2.5 text-center text-sm font-semibold text-slate-700">
              {activePhotoModal.label}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
