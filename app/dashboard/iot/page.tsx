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
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Monitoring IoT &amp; Diagnosis AI
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Pantau pembacaan mikrokontroler Retention Kit secara real-time dan evaluasi peringatan dini Lapis 2
        </p>
      </div>

      <IotMonitoringDashboard availableUnits={unitsRaw} />
    </div>
  );
}
