import React from "react";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import {
  UNIT_ROW_INCLUDE,
  UnitRowItem,
  formatUnitRowItem,
} from "@/lib/units";
import { purgeExpiredUnitsDeviceAccess } from "@/lib/unit-access";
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

  // Otomatis bersihkan perangkat penghuni dari unit yang masa garansinya sudah berakhir
  const purgedCount = await purgeExpiredUnitsDeviceAccess(rawUnits);
  const freshUnits =
    purgedCount > 0
      ? await prisma.unit.findMany({
          include: UNIT_ROW_INCLUDE,
          orderBy: { blockCode: "asc" },
        })
      : rawUnits;

  const formattedUnits: UnitRowItem[] = freshUnits.map((u) =>
    formatUnitRowItem(u)
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-medium text-slate-900">
          Unit dan stiker QR
        </h1>
        <p className="text-ui text-slate-500 mt-1">
          Semua rumah, sisa garansinya, dan stiker QR untuk penghuni
        </p>
      </div>

      <UnitsTableManager
        initialUnits={formattedUnits}
        initialStandbyDevices={standbyDevices}
      />
    </div>
  );
}
