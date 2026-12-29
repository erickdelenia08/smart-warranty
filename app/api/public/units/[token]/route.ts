import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWarrantyStatus } from "@/lib/constants";
import { NO_STORE_HEADERS } from "@/lib/units";
import { MAX_DEVICES_PER_UNIT } from "@/lib/unit-access";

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
        reports: unit.reports,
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
