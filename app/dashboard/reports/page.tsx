import React from "react";
import prisma from "@/lib/prisma";
import { getPlainLanguageSensorHint } from "@/lib/constants";
import { ReportStatus } from "@/generated/prisma/enums";
import ReportsTableManager from "@/components/dashboard/ReportsTableManager";

export const dynamic = "force-dynamic";

interface DashboardReportsPageProps {
  searchParams: Promise<{ status?: string }>;
}

const VALID_STATUS_VALUES = new Set<string>(Object.values(ReportStatus));

export default async function DashboardReportsPage({
  searchParams,
}: DashboardReportsPageProps) {
  const resolvedSearch = await searchParams;
  const statusQuery = resolvedSearch?.status?.toUpperCase() ?? "";
  const initialStatusFilter = VALID_STATUS_VALUES.has(statusQuery)
    ? statusQuery
    : "ALL";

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
          hasSensor: true,
          devices: {
            where: { isActive: true },
            select: { id: true },
          },
          sensorLogs: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              temperature: true,
              humidity: true,
              gasLevel: true,
              alertLevel: true,
            },
          },
        },
      },
    },
  });

  const reports = reportsRaw.map((r) => {
    const hasIot = r.unit.hasSensor || r.unit.devices.length > 0;
    const latestSensor = r.unit.sensorLogs[0] ?? null;

    return {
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
      technicianName: r.technicianName,
      repairNote: r.repairNote,
      createdAt: r.createdAt.toISOString(),
      sensorHint: getPlainLanguageSensorHint(latestSensor, hasIot),
      unit: {
        id: r.unit.id,
        blockCode: r.unit.blockCode,
        cluster: r.unit.cluster,
        houseType: r.unit.houseType,
        ownerName: r.unit.ownerName,
      },
    };
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-medium text-slate-900">
          Laporan kerusakan
        </h1>
        <p className="text-ui text-slate-500 mt-1">
          Semua laporan dari penghuni dan status pengerjaannya
        </p>
      </div>

      <ReportsTableManager
        key={initialStatusFilter}
        initialReports={reports}
        initialStatusFilter={initialStatusFilter}
      />
    </div>
  );
}
