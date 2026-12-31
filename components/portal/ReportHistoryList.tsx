"use client";

import React, { useState } from "react";
import {
  DamageCategory,
  ReportStatus,
  ServiceType,
} from "@/generated/prisma/enums";
import { getDamageCategoryLabel } from "@/lib/constants";
import { ChevronDown, FileText, X } from "lucide-react";
import { parseSubIssues } from "@/lib/sub-issues";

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
  technicianName?: string | null;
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
  });
}

const REPAIR_STEPS: { status: ReportStatus; label: string }[] = [
  { status: ReportStatus.PENDING, label: "Menunggu" },
  { status: ReportStatus.IN_PROGRESS, label: "Diproses" },
  { status: ReportStatus.RESOLVED, label: "Selesai" },
];

function getReportLabel(report: ReportItem): string {
  return getDamageCategoryLabel(report.category, report.customCategory);
}

/** Tanggal laporan (dan nama teknisi jika sudah ada) */
function getReportMeta(report: ReportItem): string {
  const dateText = formatDate(report.createdAt);
  if (report.technicianName?.trim()) {
    return `${dateText} • Teknisi: ${report.technicianName.trim()}`;
  }
  return dateText;
}

function RepairProgress({ status }: { status: ReportStatus }) {
  const currentIndex = REPAIR_STEPS.findIndex((s) => s.status === status);
  return (
    <ol aria-label="Tahap perbaikan" className="grid grid-cols-3 text-sm">
      {REPAIR_STEPS.map((step, index) => {
        const isReached = index <= currentIndex;
        return (
          <li
            key={step.status}
            aria-current={index === currentIndex ? "step" : undefined}
            className={`relative pt-5 text-center ${
              isReached ? "font-medium text-emerald-800" : "text-slate-500"
            }`}
          >
            {index > 0 && (
              <span
                aria-hidden="true"
                className={`absolute top-1.5 right-1/2 w-full h-0.5 -translate-y-1/2 ${
                  isReached ? "bg-emerald-600" : "bg-slate-300"
                }`}
              />
            )}
            <span
              aria-hidden="true"
              className={`absolute z-1 top-0 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full ${
                isReached ? "bg-emerald-600" : "bg-slate-300"
              }`}
            />
            {step.label}
          </li>
        );
      })}
    </ol>
  );
}

function ReportDetails({
  report,
  onOpenPhoto,
}: {
  report: ReportItem;
  onOpenPhoto: (photo: ActivePhotoModalState) => void;
}) {
  return (
    <>
      {/* Deskripsi Laporan jika ada */}
      {report.description && (
        <p className="text-base text-slate-700 leading-relaxed">
          {report.description}
        </p>
      )}

      {/* Thumbnail Foto Kerusakan Awal dari Penghuni jika ada */}
      {report.photoUrl && (
        <div>
          <button
            type="button"
            onClick={() =>
              onOpenPhoto({
                url: report.photoUrl!,
                label: "Foto bukti kerusakan",
              })
            }
            className="inline-flex items-center gap-3 text-sm font-medium text-slate-800 hover:text-slate-950 cursor-pointer"
          >
            <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={report.photoUrl}
                alt="Foto bukti kerusakan"
                className="w-full h-full object-cover"
              />
            </div>
            <span className="text-base underline underline-offset-4">
              Lihat foto kerusakan
            </span>
          </button>
        </div>
      )}

      {/* Kotak Teknisi, Catatan & Foto Hasil Perbaikan bila sudah diisi */}
      {(report.technicianName || report.repairNote || report.repairPhotoUrl) && (
        <div className="p-4 bg-slate-50 rounded-xl text-base space-y-3">
          {report.technicianName && (
            <div>
              <p className="font-medium text-slate-900">Teknisi pelaksana</p>
              <p className="mt-0.5 text-slate-700">{report.technicianName}</p>
            </div>
          )}

          {report.repairNote && (
            <div
              className={
                report.technicianName ? "pt-3 border-t border-slate-200" : ""
              }
            >
              <p className="font-medium text-slate-900">Catatan teknisi</p>
              <p className="mt-1 leading-relaxed text-slate-700">
                {report.repairNote}
              </p>
            </div>
          )}

          {report.repairPhotoUrl && (
            <div
              className={
                report.repairNote || report.technicianName
                  ? "pt-3 border-t border-slate-200"
                  : ""
              }
            >
              <p className="font-medium text-slate-900 mb-2">
                Foto hasil perbaikan teknisi
              </p>
              <button
                type="button"
                onClick={() =>
                  onOpenPhoto({
                    url: report.repairPhotoUrl!,
                    label: "Foto hasil perbaikan teknisi",
                  })
                }
                className="inline-flex items-center gap-3 text-sm font-medium text-emerald-800 hover:text-emerald-950 cursor-pointer"
              >
                <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-emerald-200 bg-white shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={report.repairPhotoUrl}
                    alt="Foto hasil perbaikan teknisi"
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="text-base underline underline-offset-4">
                  Lihat foto hasil perbaikan
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

export default function ReportHistoryList({
  reports,
  onLaporBaruClick,
}: ReportHistoryListProps) {
  const [activePhotoModal, setActivePhotoModal] =
    useState<ActivePhotoModalState | null>(null);

  if (reports.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <FileText className="w-9 h-9 text-slate-300 mx-auto mb-3" aria-hidden="true" />
        <h3 className="text-base font-medium text-slate-900">
          Belum ada laporan
        </h3>
        <p className="text-sm text-slate-600 mt-1.5 max-w-sm mx-auto mb-5 leading-relaxed">
          Rumah Anda belum memiliki catatan keluhan atau permintaan perbaikan.
        </p>
        {onLaporBaruClick && (
          <button
            type="button"
            onClick={onLaporBaruClick}
            className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span>Lapor kerusakan</span>
          </button>
        )}
      </div>
    );
  }

  const openReports = reports.filter((r) => r.status !== ReportStatus.RESOLVED);
  const resolvedReports = reports.filter(
    (r) => r.status === ReportStatus.RESOLVED
  );

  return (
    <div className="space-y-8">
      {/* Laporan yang belum selesai: tampil penuh beserta tahapnya */}
      {openReports.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-medium text-slate-900">
            Belum selesai ({openReports.length})
          </h2>
          {openReports.map((report) => (
            <article
              key={report.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5"
            >
              <div>
                <h3 className="text-lg font-medium text-slate-900">
                  {getReportLabel(report)}
                </h3>
                <p className="text-base text-slate-700">
                  {parseSubIssues(report.subIssues).join(", ")}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {getReportMeta(report)}
                </p>
              </div>
              <RepairProgress status={report.status} />
              <ReportDetails report={report} onOpenPhoto={setActivePhotoModal} />
            </article>
          ))}
        </section>
      )}

      {/* Laporan selesai: diringkas, bisa dibuka */}
      {resolvedReports.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-medium text-slate-900">
            Selesai ({resolvedReports.length})
          </h2>
          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-200">
            {resolvedReports.map((report) => (
              <details key={report.id} className="group/item">
                <summary className="flex items-center gap-3 px-5 py-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span className="flex-1 min-w-0">
                    <span className="block text-base font-medium text-slate-900">
                      {getReportLabel(report)}
                    </span>
                    <span className="block text-base text-slate-600">
                      {parseSubIssues(report.subIssues).join(", ")}
                    </span>
                  </span>
                  <ChevronDown
                    className="w-5 h-5 shrink-0 text-slate-500 transition-transform group-open/item:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="px-5 pb-5 space-y-4">
                  <p className="text-sm text-slate-500">{getReportMeta(report)}</p>
                  <ReportDetails
                    report={report}
                    onOpenPhoto={setActivePhotoModal}
                  />
                  {!report.repairNote && !report.repairPhotoUrl && (
                    <p className="text-sm text-slate-500">
                      Tidak ada catatan teknisi
                    </p>
                  )}
                </div>
              </details>
            ))}
          </div>
        </section>
      )}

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
              className="absolute top-3.5 right-3.5 min-w-10 min-h-10 p-2 bg-black/65 text-[#fff] hover:bg-black/85 rounded-full transition-colors cursor-pointer z-10 flex items-center justify-center"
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
            <div className="p-2.5 text-center text-sm font-medium text-slate-700">
              {activePhotoModal.label}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
