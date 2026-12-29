import React from "react";
import prisma from "@/lib/prisma";
import { getWarrantyStatus } from "@/lib/constants";
import ResidentPortalClient, { UnitPortalData } from "@/components/portal/ResidentPortalClient";
import { AlertCircle } from "lucide-react";

interface PageProps {
  params: Promise<{ token: string }>;
}

export const dynamic = "force-dynamic";

export default async function ResidentPortalPage({ params }: PageProps) {
  const { token } = await params;

  if (!token) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-slate-50 flex items-center justify-center p-6 text-center">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs max-w-sm">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <h1 className="text-base font-bold text-slate-900">
            Token QR Tidak Valid
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Tautan yang Anda tuju tidak memiliki token identifikasi unit rumah. Silakan scan ulang stiker QR di panel unit Anda.
          </p>
        </div>
      </div>
    );
  }

  // Ambil data unit langsung dari database
  const unit = await prisma.unit.findUnique({
    where: { qrToken: token },
    include: {
      devices: {
        where: { isActive: true },
        select: {
          id: true,
          deviceCode: true,
          mode: true,
          lastSeenAt: true,
        },
      },
      sensorLogs: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      aiInsights: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          riskScore: true,
          residentAdvice: true,
          createdAt: true,
        },
      },
      reports: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!unit) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-slate-50 flex items-center justify-center p-6 text-center">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs max-w-sm">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h1 className="text-base font-bold text-slate-900">
            Unit Tidak Ditemukan atau Akses Dicabut
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Kode QR ini tidak terdaftar dalam sistem atau hak akses penghuni telah dicabut/diperbarui oleh pengembang properti. Hubungi pengelola perumahan untuk mendapatkan tautan atau stiker QR terbaru.
          </p>
        </div>
      </div>
    );
  }

  const warranty = getWarrantyStatus(unit.bastDate, unit.warrantyDays);
  const hasActiveDevice = unit.devices.length > 0;
  const latestSensorLog = unit.sensorLogs[0] || null;
  const latestAiInsight = unit.aiInsights[0] || null;

  const initialData: UnitPortalData = {
    unit: {
      id: unit.id,
      blockCode: unit.blockCode,
      cluster: unit.cluster,
      houseType: unit.houseType,
      ownerName: unit.ownerName,
      bastDate: unit.bastDate.toISOString(),
      warrantyDays: unit.warrantyDays,
      qrToken: unit.qrToken,
    },
    warranty: {
      isActive: warranty.isActive,
      remainingDays: warranty.remainingDays,
      expiredAt: warranty.expiredAt.toISOString(),
    },
    hasActiveDevice,
    activeDevices: unit.devices.map((d) => ({
      id: d.id,
      deviceCode: d.deviceCode,
      mode: d.mode,
      lastSeenAt: d.lastSeenAt ? d.lastSeenAt.toISOString() : null,
    })),
    latestSensorLog: latestSensorLog
      ? {
          id: latestSensorLog.id,
          temperature: latestSensorLog.temperature,
          humidity: latestSensorLog.humidity,
          lightLux: latestSensorLog.lightLux,
          gasLevel: latestSensorLog.gasLevel,
          alertLevel: latestSensorLog.alertLevel,
          createdAt: latestSensorLog.createdAt.toISOString(),
        }
      : null,
    latestAiInsight: latestAiInsight
      ? {
          riskScore: latestAiInsight.riskScore,
          residentAdvice: latestAiInsight.residentAdvice,
          createdAt: latestAiInsight.createdAt.toISOString(),
        }
      : null,
    reports: unit.reports.map((r) => ({
      id: r.id,
      category: r.category,
      subIssues: r.subIssues,
      description: r.description,
      photoUrl: r.photoUrl,
      serviceType: r.serviceType,
      status: r.status,
      repairNote: r.repairNote,
      createdAt: r.createdAt.toISOString(),
    })),
  };

  return <ResidentPortalClient token={token} initialData={initialData} />;
}
