import React from "react";
import Link from "next/link";
import prisma from "@/lib/prisma";
import { DAMAGE_CATEGORIES, getDamageCategoryLabel } from "@/lib/constants";
import { DamageCategory, ReportStatus } from "@/generated/prisma/enums";
import CategoryDistributionChart from "@/components/dashboard/CategoryDistributionChart";
import AiDeveloperPanel from "@/components/dashboard/AiDeveloperPanel";
import {
  ClipboardList,
  AlertCircle,
  Clock,
  Cpu,
  ArrowRight,
} from "lucide-react";

// export const dynamic = "force-dynamic";

export default async function DashboardOverviewPage() {
  // 1. Ambil KPI Metrics
  const [
    totalReports,
    pendingReports,
    inProgressReports,
    activeIotCount,
    latestAiRec,
    firstUnit,
  ] = await Promise.all([
    prisma.damageReport.count(),
    prisma.damageReport.count({ where: { status: ReportStatus.PENDING } }),
    prisma.damageReport.count({ where: { status: ReportStatus.IN_PROGRESS } }),
    prisma.iotDevice.count({ where: { isActive: true, unitId: { not: null } } }),
    prisma.aiRecommendation.findFirst({
      orderBy: { createdAt: "desc" },
      include: { unit: true },
    }),
    prisma.unit.findFirst({ orderBy: { blockCode: "asc" } }),
  ]);

  // Skor kesehatan (100 - riskScore)
  const healthScore = Math.max(0, 100 - (latestAiRec?.riskScore ?? 15));

  // 2. Distribusi Kategori Kerusakan untuk Bar Chart
  const categoryCountsRaw = await prisma.damageReport.groupBy({
    by: ["category"],
    _count: { category: true },
  });

  const categoryCountMap = new Map<string, number>();
  categoryCountsRaw.forEach((c) => {
    categoryCountMap.set(c.category, c._count.category);
  });

  const categoryChartData = Object.values(DamageCategory).map((catKey) => ({
    key: catKey,
    name: DAMAGE_CATEGORIES[catKey]?.label || catKey,
    count: categoryCountMap.get(catKey) || 0,
  }));

  // 3. Ambil 5 Laporan Terbaru
  const latestReports = await prisma.damageReport.findMany({
    orderBy: { createdAt: "desc" },
    take: 5,
    include: {
      unit: {
        select: {
          blockCode: true,
          cluster: true,
        },
      },
    },
  });

  // Default unitId untuk panel AI
  const aiUnitId = latestAiRec?.unitId || firstUnit?.id || "";
  const aiBlockCode = latestAiRec?.unit?.blockCode || firstUnit?.blockCode || "A-01";
  const aiAdvice = latestAiRec?.developerAdvice || "";
  const aiRiskScore = latestAiRec?.riskScore ?? 15;
  const aiUpdatedAt = latestAiRec?.createdAt
    ? new Date(latestAiRec.createdAt).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    })
    : "Baru saja";

  return (
    <div className="space-y-6">
      {/* Header Halaman */}
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Executive Overview
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Ringkasan kesehatan unit perumahan, pemantauan garansi, dan keluhan penghuni
        </p>
      </div>

      {/* 1. Baris Atas: 4 Kartu KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Total Laporan */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-600">Total Tiket Laporan</span>
            <div className="p-1.5 bg-slate-100 rounded-lg text-slate-700">
              <ClipboardList className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">{totalReports}</div>
            <p className="text-[11px] text-slate-400 mt-1">Keseluruhan komplain unit</p>
          </div>
        </div>

        {/* KPI 2: Perlu Ditangani (PENDING) */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-600">Perlu Ditangani</span>
            <div className="p-1.5 bg-red-50 rounded-lg text-red-600">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-red-600">{pendingReports}</div>
            <p className="text-[11px] text-slate-400 mt-1">Menunggu disposisi teknisi</p>
          </div>
        </div>

        {/* KPI 3: Sedang Diproses (IN_PROGRESS) */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-600">Sedang Diproses</span>
            <div className="p-1.5 bg-amber-50 rounded-lg text-amber-600">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-amber-600">{inProgressReports}</div>
            <p className="text-[11px] text-slate-400 mt-1">Dalam pengerjaan lapangan</p>
          </div>
        </div>

        {/* KPI 4: IoT Aktif + Skor Kesehatan AI */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-600">IoT &amp; Kesehatan Rumah</span>
            <div className="p-1.5 bg-emerald-50 rounded-lg text-emerald-600">
              <Cpu className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">{activeIotCount}</span>
              <span className="text-xs text-slate-500 font-medium">Unit IoT Aktif</span>
            </div>
            <p className="text-[11px] text-emerald-700 font-semibold mt-1">
              Skor Kesehatan: {healthScore}/100
            </p>
          </div>
        </div>
      </div>

      {/* 2. Baris Tengah (2 Kolom): Distribusi Kategori & Panel AI */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Kolom Kiri (7 Kolom): Bar Chart Distribusi Kategori */}
        <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col">
          <div className="mb-4">
            <h2 className="text-xs font-bold text-slate-900">
              Distribusi Kerusakan per Kategori
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Frekuensi masalah teknis bangunan berdasarkan 6 area spesifik
            </p>
          </div>
          <div className="flex-1 flex items-center justify-center">
            <CategoryDistributionChart data={categoryChartData} />
          </div>
        </div>

        {/* Kolom Kanan (5 Kolom): Panel AI Insights Developer */}
        <div className="lg:col-span-5 bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col">
          <AiDeveloperPanel
            initialAdvice={aiAdvice}
            initialRiskScore={aiRiskScore}
            initialUpdatedAt={aiUpdatedAt}
            unitBlockCode={aiBlockCode}
            unitId={aiUnitId}
          />
        </div>
      </div>

      {/* 3. Baris Bawah: Ringkasan 5 Laporan Terbaru */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold text-slate-900">
              Tiket Laporan Kerusakan Terbaru
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              5 laporan terakhir yang masuk dari scan portal QR penghuni
            </p>
          </div>
          <Link
            href="/dashboard/reports"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950 transition-colors"
          >
            <span>Buka Manajemen Laporan</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Unit</th>
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4">Gejala Kerusakan</th>
                <th className="py-3 px-4">Layanan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Tanggal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {latestReports.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Belum ada laporan kerusakan yang tercatat.
                  </td>
                </tr>
              ) : (
                latestReports.map((report) => {
                  const statusBadge = {
                    PENDING: "bg-red-50 text-red-700 border-red-200",
                    IN_PROGRESS: "bg-amber-50 text-amber-700 border-amber-200",
                    RESOLVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
                  }[report.status];

                  const statusLabel = {
                    PENDING: "Menunggu",
                    IN_PROGRESS: "Diproses",
                    RESOLVED: "Selesai",
                  }[report.status];

                  const isWarranty = report.serviceType === "WARRANTY";

                  return (
                    <tr
                      key={report.id}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                        Blok {report.unit.blockCode}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                        {getDamageCategoryLabel(report.category, report.customCategory)}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                        {report.subIssues}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${isWarranty
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : "bg-purple-50 text-purple-700 border-purple-200"
                            }`}
                        >
                          {isWarranty ? "Garansi" : "Home Care"}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${statusBadge}`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-400 whitespace-nowrap text-[11px]">
                        {new Date(report.createdAt).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
