import React from "react";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import IotMonitoringDashboard from "@/components/iot/IotMonitoringDashboard";

// export const dynamic = "force-dynamic";

export default async function DashboardIotPage() {
  const session = await auth();

  // Proteksi role: Hanya DEVELOPER yang dapat mengakses monitoring IoT
  if (!session?.user || session.user.role !== "DEVELOPER") {
    redirect("/dashboard/reports");
  }

  // Ambil daftar unit untuk opsi "Pindahkan Alat"
  const unitsRaw = await prisma.unit.findMany({
    select: {
      id: true,
      blockCode: true,
      cluster: true,
    },
    orderBy: { blockCode: "asc" },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-medium text-slate-900">
          Monitoring sensor
        </h1>
        <p className="text-ui text-slate-500 mt-1">
          Kondisi rumah dari kit sensor dan saran perawatannya
        </p>
      </div>

      <IotMonitoringDashboard availableUnits={unitsRaw} />
    </div>
  );
}
