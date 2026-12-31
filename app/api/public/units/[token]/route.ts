import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { getWarrantyStatus } from "@/lib/constants";
import { NO_STORE_HEADERS } from "@/lib/units";
import {
  DEVICE_TOKEN_COOKIE,
  LAST_UNIT_COOKIE,
  MAX_DEVICES_PER_UNIT,
  enforceWarrantyAccess,
} from "@/lib/unit-access";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;

    if (!token) {
      return NextResponse.json(
        { error: "Token QR wajib disertakan" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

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
        notifications: {
          orderBy: { createdAt: "desc" },
          take: 20,
        },
        _count: {
          select: {
            deviceAccesses: true,
          },
        },
      },
    });

    if (!unit) {
      return NextResponse.json(
        {
          error:
            "Unit properti tidak ditemukan atau hak akses QR telah dicabut",
        },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    // Isolasi akses: hanya Staff login atau perangkat penghuni terdaftar pada unit ini yang boleh membaca data unit
    const session = await auth();
    const isStaff =
      session?.user?.role === "DEVELOPER" || session?.user?.role === "TEKNISI";

    // Jika masa garansi habis, otomatis hapus seluruh akses perangkat penghuni & tutup akses non-staff
    const warrantyGate = await enforceWarrantyAccess(unit);
    if (!isStaff && warrantyGate.expired) {
      const response = NextResponse.json(
        {
          error:
            "Masa garansi unit telah berakhir. Akses portal penghuni telah ditutup otomatis.",
          warrantyExpired: true,
          expiredAt: warrantyGate.expiredAt.toISOString(),
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
      response.cookies.delete(DEVICE_TOKEN_COOKIE);
      response.cookies.delete(LAST_UNIT_COOKIE);
      return response;
    }

    if (!isStaff) {
      const cookieStore = await cookies();
      const deviceToken = cookieStore.get(DEVICE_TOKEN_COOKIE)?.value;
      const authorizedDevice = deviceToken
        ? await prisma.unitDeviceAccess.findFirst({
            where: { unitId: unit.id, deviceToken },
            select: { id: true },
          })
        : null;

      if (!authorizedDevice) {
        return NextResponse.json(
          {
            error:
              "Akses ditolak: Anda hanya dapat mengakses data rumah Anda sendiri",
          },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
    }

    const warranty = getWarrantyStatus(unit.bastDate, unit.warrantyDays);
    const hasActiveDevice = unit.hasSensor || unit.devices.length > 0;
    const latestSensorLog = unit.sensorLogs[0] || null;
    const latestAiInsight = unit.aiInsights[0] || null;
    const unreadNotificationCount = unit.notifications.filter(
      (n) => !n.isRead
    ).length;

    return NextResponse.json(
      {
        unit: {
          id: unit.id,
          blockCode: unit.blockCode,
          cluster: unit.cluster,
          houseType: unit.houseType,
          ownerName: unit.ownerName,
          notificationEmail: unit.notificationEmail,
          bastDate: unit.bastDate,
          warrantyDays: unit.warrantyDays,
          qrToken: unit.qrToken,
        },
        warranty,
        hasActiveDevice,
        activeDevices: unit.devices,
        latestSensorLog,
        latestAiInsight,
        reports: unit.reports.map((r) => ({
          id: r.id,
          unitId: r.unitId,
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
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        })),
        notifications: unit.notifications,
        unreadNotificationCount,
        accessSummary: {
          activeCount: unit._count.deviceAccesses,
          maxDevices: MAX_DEVICES_PER_UNIT,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("[API Public Unit Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data unit" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
