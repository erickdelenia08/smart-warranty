import React from "react";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import {
  UNIT_ROW_INCLUDE,
  UnitRowItem,
  formatUnitRowItem,
} from "@/lib/units";
import UnitsTableManager from "@/components/dashboard/UnitsTableManager";

export const dynamic = "force-dynamic";

export default async function DashboardUnitsPage() {
  const session = await auth();

  // Role TEKNISI tidak memiliki akses ke halaman manajemen unit
  if (!session?.user || session.user.role !== "DEVELOPER") {
    redirect("/dashboard/reports");
  }

  const [rawUnits, standbyDevices] = await Promise.all([
    prisma.unit.findMany({
      include: UNIT_ROW_INCLUDE,
      orderBy: { blockCode: "asc" },
    }),
    prisma.iotDevice.findMany({
      where: { unitId: null, isActive: true },
      select: { id: true, deviceCode: true, mode: true },
      orderBy: { deviceCode: "asc" },
    }),
  ]);

  const formattedUnits: UnitRowItem[] = rawUnits.map((u) =>
    formatUnitRowItem(u)
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Unit Perumahan &amp; Stiker QR
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Daftar seluruh unit properti, status masa retensi garansi, dan generator stiker QR fisik
        </p>
      </div>

      <UnitsTableManager
        initialUnits={formattedUnits}
        initialStandbyDevices={standbyDevices}
      />
    </div>
  );
}
