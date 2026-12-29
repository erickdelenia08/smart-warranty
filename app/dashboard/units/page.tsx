import React from "react";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { getWarrantyStatus } from "@/lib/constants";
import UnitsTableManager, { UnitRowItem } from "@/components/dashboard/UnitsTableManager";

// export const dynamic = "force-dynamic";

export default async function DashboardUnitsPage() {
  const session = await auth();

  // Role TEKNISI tidak memiliki akses ke halaman manajemen unit
  if (!session?.user || session.user.role !== "DEVELOPER") {
    redirect("/dashboard/reports");
  }

  const rawUnits = await prisma.unit.findMany({
    include: {
      devices: {
        select: {
          id: true,
          deviceCode: true,
          mode: true,
          isActive: true,
          lastSeenAt: true,
        },
      },
      _count: {
        select: {
          reports: true,
          sensorLogs: true,
          deviceAccesses: true,
        },
      },
    },
    orderBy: { blockCode: "asc" },
  });

  const formattedUnits: UnitRowItem[] = rawUnits.map((u) => {
    const warranty = getWarrantyStatus(u.bastDate, u.warrantyDays);
    return {
      id: u.id,
      blockCode: u.blockCode,
      cluster: u.cluster,
      houseType: u.houseType,
      ownerName: u.ownerName,
      bastDate: u.bastDate.toISOString(),
      warrantyDays: u.warrantyDays,
      qrToken: u.qrToken,
      warranty: {
        isActive: warranty.isActive,
        remainingDays: warranty.remainingDays,
        expiredAt: warranty.expiredAt.toISOString(),
      },
      devices: u.devices.map((d) => ({
        id: d.id,
        deviceCode: d.deviceCode,
        mode: d.mode,
        isActive: d.isActive,
        lastSeenAt: d.lastSeenAt ? d.lastSeenAt.toISOString() : null,
      })),
      _count: u._count,
    };
  });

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

      <UnitsTableManager initialUnits={formattedUnits} />
    </div>
  );
}
