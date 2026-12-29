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
  serviceType: ServiceType;
  status: ReportStatus;
  repairNote: string | null;
  createdAt: string | Date;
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
  const [activePhotoModal, setActivePhotoModal] = useState<string | null>(null);

  if (reports.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center shadow-xs">
        <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
        <h3 className="text-sm font-semibold text-slate-800">
          Belum Ada Riwayat Laporan
        </h3>
        <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto mb-4">
          Unit Anda belum memiliki catatan keluhan atau permintaan perbaikan.
        </p>
        {onLaporBaruClick && (
          <button
            type="button"
            onClick={onLaporBaruClick}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span>Laporkan Kerusakan</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {reports.map((report) => {
        const CategoryIcon =
          CATEGORY_ICONS[report.category] || FileText;
        const categoryLabel = getDamageCategoryLabel(
          report.category,
          report.customCategory
        );

        // Status badge functional colors:
        // merah (red) untuk Menunggu, kuning (amber) untuk Diproses, hijau (emerald) untuk Selesai
        const statusConfig = {
          PENDING: {
            label: "Menunggu",
            bg: "bg-red-50 text-red-700 border-red-200",
            icon: AlertCircle,
          },
          IN_PROGRESS: {
            label: "Diproses",
            bg: "bg-amber-50 text-amber-700 border-amber-200",
            icon: Clock,
          },
          RESOLVED: {
            label: "Selesai",
            bg: "bg-emerald-50 text-emerald-700 border-emerald-200",
            icon: CheckCircle2,
          },
        }[report.status];

        const StatusIcon = statusConfig.icon;

        // Service type badge
        const isWarranty = report.serviceType === "WARRANTY";

        // Parsing subIssues (comma separated atau string tunggal)
        const chips = report.subIssues
          ? report.subIssues.split(",").map((s) => s.trim()).filter(Boolean)
          : [];

        return (
          <div
            key={report.id}
            className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3"
          >
            {/* Header Tiket: Kategori & Status Badges */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-slate-100 text-slate-700 rounded-lg shrink-0">
                  <CategoryIcon className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 leading-tight">
                    {categoryLabel}
                  </h4>
                  <span className="text-[10px] text-slate-400">
                    {formatDate(report.createdAt)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Badge Jenis Layanan */}
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                    isWarranty
                      ? "bg-blue-50 text-blue-700 border-blue-200"
                      : "bg-purple-50 text-purple-700 border-purple-200"
                  }`}
                >
                  {isWarranty ? "Klaim Garansi" : "Home Care"}
                </span>

                {/* Badge Status Pengerjaan */}
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${statusConfig.bg}`}
                >
                  <StatusIcon className="w-3 h-3" />
                  <span>{statusConfig.label}</span>
                </span>
              </div>
            </div>

            {/* Gejala Kerusakan */}
            {chips.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {chips.map((chip, idx) => (
                  <span
                    key={idx}
                    className="inline-block text-[11px] font-medium bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            )}

            {/* Deskripsi Laporan jika ada */}
            {report.description && (
              <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100 leading-relaxed">
                {report.description}
              </p>
            )}

            {/* Thumbnail Foto Bukti jika ada */}
            {report.photoUrl && (
              <div>
                <button
                  type="button"
                  onClick={() => setActivePhotoModal(report.photoUrl)}
                  className="group relative inline-flex items-center gap-2 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                >
                  <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={report.photoUrl}
                      alt="Foto Bukti"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>
                  <div className="text-left">
                    <span className="block text-[11px] text-slate-800 font-medium group-hover:underline">
                      Lihat Foto Kerusakan
                    </span>
                    <span className="text-[10px] text-slate-400 flex items-center gap-0.5">
                      Klik untuk memperbesar <ExternalLink className="w-2.5 h-2.5" />
                    </span>
                  </div>
                </button>
              </div>
            )}

            {/* Kotak Catatan Perbaikan Teknisi bila sudah diisi */}
            {report.repairNote && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 text-xs">
                <div className="flex items-center gap-1.5 font-bold mb-1 text-emerald-800 text-[11px]">
                  <Wrench className="w-3.5 h-3.5" />
                  <span>Catatan Tindakan Teknisi:</span>
                </div>
                <p className="leading-relaxed text-emerald-950 font-normal">
                  {report.repairNote}
                </p>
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
            className="relative max-w-sm w-full bg-white rounded-xl overflow-hidden shadow-2xl p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActivePhotoModal(null)}
              className="absolute top-3 right-3 p-1.5 bg-black/60 text-white hover:bg-black/80 rounded-full transition-colors cursor-pointer z-10"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="relative max-h-[75vh] flex items-center justify-center bg-black rounded-lg overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhotoModal}
                alt="Foto Bukti Kerusakan"
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
            <div className="p-2 text-center text-xs text-slate-500">
              Foto Bukti Pelaporan Kerusakan
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
