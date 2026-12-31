import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { createIotDeviceSchema } from "@/lib/validations";
import {
  NO_STORE_HEADERS,
  buildUnitPortalPath,
  isPrismaUniqueConstraintError,
  safeParseJsonBody,
} from "@/lib/units";

function generateDeviceKey(): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    ""
  );
  return `esp32-${hex}`;
}

/**
 * GET /api/iot/devices
 * Khusus DEVELOPER: Mengembalikan daftar seluruh perangkat IoT.
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    if (session.user.role !== "DEVELOPER") {
      return NextResponse.json(
        {
          error:
            "Akses ditolak: Hanya role DEVELOPER yang dapat melihat daftar perangkat IoT",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const devices = await prisma.iotDevice.findMany({
      include: {
        unit: {
          select: {
            id: true,
            blockCode: true,
            cluster: true,
            houseType: true,
          },
        },
      },
      orderBy: { deviceCode: "asc" },
    });

    return NextResponse.json(devices, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("[API GET IoT Devices Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil daftar perangkat IoT" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * POST /api/iot/devices
 * Khusus DEVELOPER: Mendaftarkan perangkat IoT baru (standby atau langsung dipasang ke unit).
 */
export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    if (session.user.role !== "DEVELOPER") {
      return NextResponse.json(
        {
          error:
            "Akses ditolak: Hanya role DEVELOPER yang dapat menambah perangkat IoT",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const parsedBody = await safeParseJsonBody(request);
    if (!parsedBody.ok) {
      return NextResponse.json(
        { error: "Format JSON request tidak valid" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const validation = createIotDeviceSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      return NextResponse.json(
        {
          error:
            validation.error.issues[0]?.message ||
            "Format data perangkat IoT tidak valid",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { deviceCode, deviceKey: customKey, mode, unitId } = validation.data;

    const existingCode = await prisma.iotDevice.findUnique({
      where: { deviceCode },
      select: { id: true },
    });
    if (existingCode) {
      return NextResponse.json(
        { error: `Perangkat dengan kode ${deviceCode} sudah terdaftar` },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    let deviceKey = customKey ?? "";
    if (deviceKey) {
      const existingKey = await prisma.iotDevice.findUnique({
        where: { deviceKey },
        select: { id: true },
      });
      if (existingKey) {
        return NextResponse.json(
          { error: "Device key tersebut sudah digunakan oleh perangkat lain" },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
    } else {
      for (let attempt = 0; attempt < 3; attempt++) {
        const candidate = generateDeviceKey();
        const collision = await prisma.iotDevice.findUnique({
          where: { deviceKey: candidate },
          select: { id: true },
        });
        if (!collision) {
          deviceKey = candidate;
          break;
        }
      }
      if (!deviceKey) {
        return NextResponse.json(
          { error: "Gagal menghasilkan device key unik. Silakan coba lagi." },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
    }

    let targetUnitQrToken: string | null = null;
    if (unitId) {
      const targetUnit = await prisma.unit.findUnique({
        where: { id: unitId },
        select: { id: true, qrToken: true },
      });
      if (!targetUnit) {
        return NextResponse.json(
          { error: "Unit tujuan pemasangan tidak ditemukan" },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      targetUnitQrToken = targetUnit.qrToken;
    }

    const createdDevice = await prisma.$transaction(async (tx) => {
      const device = await tx.iotDevice.create({
        data: {
          deviceCode,
          deviceKey,
          mode,
          isActive: true,
          unitId: unitId ?? null,
        },
        include: {
          unit: {
            select: {
              id: true,
              blockCode: true,
              cluster: true,
              houseType: true,
            },
          },
        },
      });

      if (unitId) {
        await tx.unit.update({
          where: { id: unitId },
          data: { hasSensor: true },
        });
      }

      return device;
    });

    const standbyDevices = await prisma.iotDevice.findMany({
      where: { unitId: null, isActive: true },
      select: { id: true, deviceCode: true, mode: true },
      orderBy: { deviceCode: "asc" },
    });

    revalidatePath("/dashboard/iot");
    revalidatePath("/dashboard/units");
    if (targetUnitQrToken) {
      revalidatePath(buildUnitPortalPath(targetUnitQrToken));
    }

    return NextResponse.json(
      {
        device: createdDevice,
        standbyDevices,
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      return NextResponse.json(
        { error: "Kode perangkat atau device key sudah terdaftar" },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    console.error("[API POST IoT Devices Error]:", error);
    return NextResponse.json(
      { error: "Gagal menambahkan perangkat IoT baru" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
