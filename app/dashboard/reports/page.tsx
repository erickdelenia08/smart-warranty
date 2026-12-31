import React from "react";
import prisma from "@/lib/prisma";
import ReportsTableManager from "@/components/dashboard/ReportsTableManager";

export const dynamic = "force-dynamic";

export default async function DashboardReportsPage() {
  const reportsRaw = await prisma.damageReport.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      unit: {
        select: {
          id: true,
          blockCode: true,
          cluster: true,
          houseType: true,
          ownerName: true,
        },
      },
    },
  });

  const reports = reportsRaw.map((r) => ({
    id: r.id,
    unitId: r.unitId,
    category: r.category,
    customCategory: r.customCategory,
    subIssues: r.subIssues,
    description: r.description,
    photoUrl: r.photoUrl,
    repairPhotoUrl: r.repairPhotoUrl,
    reporterWa: r.reporterWa,
    serviceType: r.serviceType,
    status: r.status,
    repairNote: r.repairNote,
    createdAt: r.createdAt.toISOString(),
    unit: r.unit,
  }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Manajemen Laporan Kerusakan
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Daftar seluruh tiket komplain kerusakan dari penghuni unit beserta disposisi penanganan teknisi
        </p>
      </div>

      <ReportsTableManager initialReports={reports} />
    </div>
  );
}
