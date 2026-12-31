import React from "react";
import Link from "next/link";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import {
  DAMAGE_CATEGORIES,
  getDamageCategoryLabel,
  getWarrantyStatus,
} from "@/lib/constants";
import { getOverviewAiInsightsData } from "@/lib/ai";
import { DamageCategory, ReportStatus } from "@/generated/prisma/enums";
import HouseDamageSection from "@/components/dashboard/HouseDamageSection";
import StatusLabel from "@/components/dashboard/StatusLabel";
import BlockPlate from "@/components/ui/BlockPlate";
import { parseSubIssues } from "@/lib/sub-issues";
import AiDeveloperPanel from "@/components/dashboard/AiDeveloperPanel";
import { ArrowRight } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardOverviewPage() {
  const session = await auth();
  const isTeknisi = session?.user?.role === "TEKNISI";

  // 1. Ambil KPI Metrics
  const [
    totalReports,
    pendingReports,
    inProgressReports,
    resolvedReports,
    activeIotCount,
    aiOverviewData,
    units,
  ] = await Promise.all([
    prisma.damageReport.count(),
    prisma.damageReport.count({ where: { status: ReportStatus.PENDING } }),
    prisma.damageReport.count({ where: { status: ReportStatus.IN_PROGRESS } }),
    prisma.damageReport.count({ where: { status: ReportStatus.RESOLVED } }),
    prisma.iotDevice.count({ where: { isActive: true, unitId: { not: null } } }),
    getOverviewAiInsightsData(),
    prisma.unit.findMany({
      select: { bastDate: true, warrantyDays: true },
    }),
  ]);

  // 2. Distribusi Kategori Kerusakan untuk gambar potongan rumah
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

  const activeWarrantyCount = units.filter(
    (unit) => getWarrantyStatus(unit.bastDate, unit.warrantyDays).isActive
  ).length;

  const developerStaticStats = [
    {
      label: "Garansi aktif",
      value: activeWarrantyCount,
      total: `dari ${units.length} rumah`,
      surface: "bg-emerald-50",
      ink: "text-emerald-800",
    },
    {
      label: "Sensor aktif",
      value: activeIotCount,
      total: `dari ${units.length} rumah`,
      surface: "bg-slate-100",
      ink: "text-slate-800",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header Halaman */}
      <div>
        <h1 className="text-3xl font-medium text-slate-900">
          Ringkasan
        </h1>
        <p className="text-base text-slate-600 mt-2">
          {isTeknisi
            ? "Pantau pekerjaan perbaikan rumah dari laporan penghuni"
            : "Laporan kerusakan, garansi, dan kondisi rumah di semua blok"}
        </p>
      </div>

      {/* 1. Kartu Ringkasan Utama (Role-Aware) */}
      {isTeknisi ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link
            href="/dashboard/reports?status=PENDING"
            className={`group rounded-xl p-5 sm:p-6 transition-colors ${
              pendingReports > 0
                ? "bg-amber-100 hover:bg-amber-200 text-amber-900"
                : "bg-slate-100 hover:bg-slate-200 text-slate-800"
            }`}
          >
            <h2 className="text-base font-medium">Perlu ditangani</h2>
            <p className="mt-4 text-5xl font-medium leading-none tabular-nums">
              {pendingReports}
            </p>
            <p className="mt-4 flex items-center gap-2 text-base">
              <span className="underline underline-offset-4">Buka antrean</span>
              <ArrowRight className="hidden sm:block w-4 h-4" />
            </p>
          </Link>

          <Link
            href="/dashboard/reports?status=IN_PROGRESS"
            className="group rounded-xl p-5 sm:p-6 transition-colors bg-blue-50 hover:bg-blue-100 text-blue-800"
          >
            <h2 className="text-base font-medium">Sedang dikerjakan</h2>
            <p className="mt-4 text-5xl font-medium leading-none tabular-nums">
              {inProgressReports}
            </p>
            <p className="mt-4 flex items-center gap-2 text-base">
              <span className="underline underline-offset-4">Lanjutkan</span>
              <ArrowRight className="hidden sm:block w-4 h-4" />
            </p>
          </Link>

          <Link
            href="/dashboard/reports?status=RESOLVED"
            className="group rounded-xl p-5 sm:p-6 transition-colors bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
          >
            <h2 className="text-base font-medium">Selesai</h2>
            <p className="mt-4 text-5xl font-medium leading-none tabular-nums">
              {resolvedReports}
            </p>
            <p className="mt-4 flex items-center gap-2 text-base">
              <span className="underline underline-offset-4">Lihat arsip</span>
              <ArrowRight className="hidden sm:block w-4 h-4" />
            </p>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <Link
            href="/dashboard/reports?status=PENDING"
            className={`group rounded-xl p-5 sm:p-6 transition-colors ${
              pendingReports > 0
                ? "bg-amber-100 hover:bg-amber-200 text-amber-900"
                : "bg-slate-100 hover:bg-slate-200 text-slate-800"
            }`}
          >
            <h2 className="text-base font-medium">Perlu ditangani</h2>
            <p className="mt-4 text-5xl font-medium leading-none tabular-nums">
              {pendingReports}
            </p>
            <p className="mt-4 flex items-center gap-2 text-base">
              <span className="underline underline-offset-4">Lihat laporan</span>
              <ArrowRight className="hidden sm:block w-4 h-4" />
            </p>
          </Link>

          <Link
            href="/dashboard/reports?status=IN_PROGRESS"
            className="group rounded-xl p-5 sm:p-6 transition-colors bg-blue-50 hover:bg-blue-100 text-blue-800"
          >
            <h2 className="text-base font-medium">Diproses</h2>
            <p className="mt-4 text-5xl font-medium leading-none tabular-nums">
              {inProgressReports}
            </p>
            <p className="mt-4 flex items-center gap-2 text-base">
              <span className="underline underline-offset-4">
                dari {totalReports} laporan
              </span>
              <ArrowRight className="hidden sm:block w-4 h-4" />
            </p>
          </Link>

          {developerStaticStats.map((stat) => (
            <section
              key={stat.label}
              className={`rounded-xl p-5 sm:p-6 ${stat.surface} ${stat.ink}`}
            >
              <h2 className="text-base font-medium">{stat.label}</h2>
              <p className="mt-4 text-5xl font-medium leading-none tabular-nums">
                {stat.value}
              </p>
              <p className="mt-4 text-base">{stat.total}</p>
            </section>
          ))}
        </div>
      )}

      {/* 2. Potongan rumah dan saran perawatan */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-8 bg-white p-5 sm:p-6 rounded-xl border border-slate-200">
          <h2 className="text-lg font-medium text-slate-900">
            Bagian rumah yang paling sering rusak
          </h2>
          <p className="text-ui text-slate-500 mt-1 mb-6">
            Jumlah laporan per bagian, dari semua blok
          </p>
          <HouseDamageSection data={categoryChartData} />
        </section>

        <section className="xl:col-span-4 bg-white p-5 sm:p-6 rounded-xl border border-slate-200">
          <AiDeveloperPanel initialData={aiOverviewData} />
        </section>
      </div>

      {/* 3. Baris Bawah: Ringkasan 5 Laporan Terbaru */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-lg font-medium text-slate-900">
            Laporan terbaru
          </h2>
          <Link
            href="/dashboard/reports"
            className="inline-flex items-center gap-2 py-2 text-ui font-medium text-slate-700 hover:text-slate-950 transition-colors"
          >
            <span>Lihat semua</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-ui text-slate-500">
                <th className="py-3 pl-5 sm:pl-6 pr-4 font-normal">Rumah</th>
                <th className="py-3 px-4 font-normal">Kerusakan</th>
                <th className="py-3 px-4 font-normal">Status</th>
                <th className="hidden sm:table-cell py-3 pl-4 pr-6 font-normal text-right">
                  Tanggal
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-ui text-slate-700">
              {latestReports.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    Belum ada laporan kerusakan
                  </td>
                </tr>
              ) : (
                latestReports.map((report) => (
                  <tr key={report.id}>
                    <td className="py-4 pl-5 sm:pl-6 pr-4 whitespace-nowrap">
                      <BlockPlate code={report.unit.blockCode} />
                    </td>
                    <td className="py-4 px-4">
                      <span className="block text-base text-slate-900">
                        {getDamageCategoryLabel(report.category, report.customCategory)}
                      </span>
                      <span className="block text-slate-500">
                        {parseSubIssues(report.subIssues).join(", ")}
                      </span>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <StatusLabel status={report.status} />
                    </td>
                    <td className="hidden sm:table-cell py-4 pl-4 pr-6 text-right text-slate-500 whitespace-nowrap">
                      {new Date(report.createdAt).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
