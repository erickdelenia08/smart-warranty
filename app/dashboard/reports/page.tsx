import React from "react";
import { getDashboardReportList } from "@/lib/report-list";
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

  const reports = await getDashboardReportList();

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
