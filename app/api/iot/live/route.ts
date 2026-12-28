import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";

/**
 * GET /api/iot/live
 * Memerlukan autentikasi role DEVELOPER.
 * Menerima query ?deviceId=... (default perangkat aktif pertama).
 * Mengembalikan daftar semua perangkat IoT, 20 log telemetri terakhir, dan 1 rekomendasi AI terakhir.
 */
export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.user.role !== "DEVELOPER") {
      return NextResponse.json(
        { error: "Akses ditolak: Hanya role DEVELOPER yang dapat mengakses IoT Live" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const queryDeviceId = searchParams.get("deviceId");

    // 1. Ambil seluruh perangkat IoT beserta relasi unit
    const allDevices = await prisma.iotDevice.findMany({
      include: {
        unit: {
          select: {
            id: true,
            blockCode: true,
            cluster: true,
            houseType: true,
            ownerName: true,
          },
        },
      },
      orderBy: { deviceCode: "asc" },
    });

    // 2. Tentukan perangkat yang dipilih (berdasarkan id/code, atau aktif pertama, atau pertama)
    const selectedDevice =
      (queryDeviceId &&
        allDevices.find(
          (d) => d.id === queryDeviceId || d.deviceCode === queryDeviceId
        )) ||
      allDevices.find((d) => d.isActive && d.unitId) ||
      allDevices[0] ||
      null;

    let recentLogs: {
      id: string;
      deviceId: string;
      unitId: string;
      temperature: number;
      humidity: number;
      lightLux: number;
      gasLevel: number;
      alertLevel: string;
      createdAt: Date;
    }[] = [];
    let latestAiInsight = null;

    if (selectedDevice) {
      // Ambil 20 log terakhir
      const logsDesc = await prisma.sensorLog.findMany({
        where: { deviceId: selectedDevice.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      });

      // Balik urutan agar ramah grafik tren waktu (kronologis lampau -> terkini)
      recentLogs = logsDesc.reverse();

      // Ambil 1 AI Recommendation terakhir untuk unit perangkat tersebut
      if (selectedDevice.unitId) {
        latestAiInsight = await prisma.aiRecommendation.findFirst({
          where: { unitId: selectedDevice.unitId },
          orderBy: { createdAt: "desc" },
        });
      }
    }

    return NextResponse.json({
      devices: allDevices,
      selectedDevice,
      recentLogs,
      latestAiInsight,
    });
  } catch (error) {
    console.error("[API GET IoT Live Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data IoT live" },
      { status: 500 }
    );
  }
}
