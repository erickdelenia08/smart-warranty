import React from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { getWarrantyStatus } from "@/lib/constants";
import {
  checkUnitDeviceAccess,
  DEVICE_TOKEN_COOKIE,
  enforceWarrantyAccess,
} from "@/lib/unit-access";
import ResidentPortalClient, {
  UnitPortalData,
} from "@/components/portal/ResidentPortalClient";
import DeviceLimitReached from "@/components/portal/DeviceLimitReached";
import WarrantyExpiredNotice from "@/components/portal/WarrantyExpiredNotice";
import { AlertCircle } from "lucide-react";

interface PageProps {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ tab?: string }>;
}

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { token } = await params;
  const safeToken = encodeURIComponent(token);

  const unit = token
    ? await prisma.unit.findUnique({
        where: { qrToken: token },
        select: { blockCode: true, cluster: true },
      })
    : null;

  const title = unit
    ? `Blok ${unit.blockCode} — Smart Warranty`
    : "Portal Unit — Smart Warranty";
  const shortTitle = unit ? `Blok ${unit.blockCode}` : "Portal Unit";
  const description = unit
    ? `Halaman layanan penghuni, garansi, & sensor rumah untuk Blok ${unit.blockCode} (${unit.cluster}).`
    : "Halaman unik layanan penghuni berdasarkan QR unit rumah.";

  return {
    title,
    description,
    manifest: `/api/public/units/${safeToken}/manifest`,
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: shortTitle,
    },
  };
}

export default async function ResidentPortalPage({
  params,
  searchParams,
}: PageProps) {
  const { token } = await params;
  const resolvedSearch = await searchParams;

  if (!token) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-slate-50 dark:bg-app-page flex items-center justify-center p-6 text-center">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs max-w-sm">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <h1 className="text-base font-semibold text-slate-900">
            Token QR Tidak Valid
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Tautan yang Anda tuju tidak memiliki token identifikasi unit rumah. Silakan scan ulang stiker QR di panel unit Anda.
          </p>
        </div>
      </div>
    );
  }

  // Ambil data unit dasar dulu untuk cek garansi & batas akses 4 perangkat sebelum memuat data sensitif
  const unitBasic = await prisma.unit.findUnique({
    where: { qrToken: token },
    select: {
      id: true,
      blockCode: true,
      cluster: true,
      bastDate: true,
      warrantyDays: true,
    },
  });

  if (!unitBasic) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-slate-50 dark:bg-app-page flex items-center justify-center p-6 text-center">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs max-w-sm">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h1 className="text-base font-semibold text-slate-900">
            Unit Tidak Ditemukan atau Akses Dicabut
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Kode QR ini tidak terdaftar dalam sistem atau hak akses penghuni telah dicabut/diperbarui oleh pengembang properti. Hubungi pengelola perumahan untuk mendapatkan tautan atau stiker QR terbaru.
          </p>
        </div>
      </div>
    );
  }

  const session = await auth();
  const isStaff =
    session?.user?.role === "DEVELOPER" || session?.user?.role === "TEKNISI";

  // Jika masa garansi habis, otomatis hapus seluruh perangkat penghuni & tutup portal penghuni
  const warrantyGate = await enforceWarrantyAccess(unitBasic);
  if (!isStaff && warrantyGate.expired) {
    return (
      <WarrantyExpiredNotice
        blockCode={unitBasic.blockCode}
        cluster={unitBasic.cluster}
        expiredAt={warrantyGate.expiredAt}
      />
    );
  }

  const cookieStore = await cookies();
  const deviceToken = cookieStore.get(DEVICE_TOKEN_COOKIE)?.value;
  const accessCheck = await checkUnitDeviceAccess(unitBasic.id, deviceToken);

  if (!isStaff && !accessCheck.allowed) {
    return (
      <DeviceLimitReached
        blockCode={unitBasic.blockCode}
        cluster={unitBasic.cluster}
        activeCount={accessCheck.activeCount}
        maxDevices={accessCheck.maxDevices}
        boundToOtherUnit={accessCheck.boundToOtherUnit}
      />
    );
  }

  // Ambil data lengkap unit setelah akses diizinkan
  const unit = await prisma.unit.findUnique({
    where: { id: unitBasic.id },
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
      notifications: {
        orderBy: { createdAt: "desc" },
        take: 20,
      },
    },
  });

  if (!unit) {
    return null;
  }

  const warranty = getWarrantyStatus(unit.bastDate, unit.warrantyDays);
  const hasActiveDevice = unit.hasSensor || unit.devices.length > 0;
  const latestSensorLog = unit.sensorLogs[0] || null;
  const latestAiInsight = unit.aiInsights[0] || null;
  const unreadNotificationCount = unit.notifications.filter(
    (n) => !n.isRead
  ).length;

  const initialData: UnitPortalData = {
    unit: {
      id: unit.id,
      blockCode: unit.blockCode,
      cluster: unit.cluster,
      houseType: unit.houseType,
      ownerName: unit.ownerName,
      notificationEmail: unit.notificationEmail,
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
      customCategory: r.customCategory,
      subIssues: r.subIssues,
      description: r.description,
      photoUrl: r.photoUrl,
      repairPhotoUrl: r.repairPhotoUrl,
      serviceType: r.serviceType,
      status: r.status,
      technicianName: r.technicianName,
      repairNote: r.repairNote,
      createdAt: r.createdAt.toISOString(),
    })),
    notifications: unit.notifications.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    })),
    unreadNotificationCount,
  };

  return (
    <ResidentPortalClient
      token={token}
      initialData={initialData}
      initialTab={resolvedSearch.tab}
      initialAccess={{
        isStaff,
        device: accessCheck.device
          ? {
              id: accessCheck.device.id,
              label: accessCheck.device.label,
              email: accessCheck.device.email,
              hasPush: accessCheck.device.hasPush,
            }
          : null,
        activeCount: accessCheck.activeCount,
        maxDevices: accessCheck.maxDevices,
      }}
    />
  );
}
