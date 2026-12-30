import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { reassignDeviceSchema } from "@/lib/validations";
import { DeviceMode } from "@/generated/prisma/enums";
import { NO_STORE_HEADERS, buildUnitPortalPath } from "@/lib/units";

/**
 * PATCH /api/iot/devices/[id]
 * Memerlukan autentikasi role DEVELOPER.
 * Untuk memindahkan unitId (bisa null untuk lepas alat) dan mengubah mode perangkat.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.user.role !== "DEVELOPER") {
      return NextResponse.json(
        { error: "Akses ditolak: Hanya role DEVELOPER yang dapat mengonfigurasi perangkat" },
        { status: 403 }
      );
    }

    const { id } = await params;
    if (!id) {
      return NextResponse.json(
        { error: "ID perangkat IoT wajib disertakan" },
        { status: 400 }
      );
    }

    const existingDevice = await prisma.iotDevice.findUnique({
      where: { id },
      include: {
        unit: {
          select: {
            id: true,
            qrToken: true,
          },
        },
      },
    });

    if (!existingDevice) {
      return NextResponse.json(
        { error: "Perangkat IoT tidak ditemukan" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const body = await request.json();
    const validation = reassignDeviceSchema.safeParse({
      deviceId: id,
      ...body,
    });

    if (!validation.success) {
      return NextResponse.json(
        {
          error:
            validation.error.issues[0]?.message ||
            "Format data perubahan perangkat tidak valid",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { unitId, mode, isActive } = validation.data;
    const previousUnitId = existingDevice.unitId;
    const previousUnitQrToken = existingDevice.unit?.qrToken ?? null;
    const nextUnitId = unitId !== undefined ? unitId : existingDevice.unitId;
    const nextIsActive =
      isActive !== undefined ? isActive : existingDevice.isActive;

    // Jika unit tujuan diisi (bukan null), pastikan unit ada
    let targetUnitQrToken: string | null = null;
    if (nextUnitId) {
      const targetUnit = await prisma.unit.findUnique({
        where: { id: nextUnitId },
        select: { id: true, qrToken: true },
      });

      if (!targetUnit) {
        return NextResponse.json(
          { error: "Unit tujuan tidak ditemukan" },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      targetUnitQrToken = targetUnit.qrToken;
    }

    const updatedDevice = await prisma.$transaction(async (tx) => {
      const device = await tx.iotDevice.update({
        where: { id },
        data: {
          unitId: nextUnitId,
          ...(mode && { mode: mode as DeviceMode }),
          ...(isActive !== undefined && { isActive }),
        },
        include: {
          unit: true,
        },
      });

      // Sinkronkan unit tujuan: otomatis tandai hasSensor = true saat alat aktif terpasang
      if (nextUnitId && nextIsActive) {
        await tx.unit.update({
          where: { id: nextUnitId },
          data: { hasSensor: true },
        });
      }

      // Sinkronkan unit asal: jika alat dipindah/dilepas/dinonaktifkan dan tidak ada alat aktif lain, set hasSensor = false
      if (previousUnitId && (previousUnitId !== nextUnitId || !nextIsActive)) {
        const remainingActiveDevices = await tx.iotDevice.count({
          where: {
            unitId: previousUnitId,
            isActive: true,
          },
        });

        if (remainingActiveDevices === 0) {
          await tx.unit.update({
            where: { id: previousUnitId },
            data: { hasSensor: false },
          });
        }
      }

      return device;
    });

    revalidatePath("/dashboard/iot");
    revalidatePath("/dashboard/units");
    if (previousUnitQrToken) {
      revalidatePath(buildUnitPortalPath(previousUnitQrToken));
    }
    if (targetUnitQrToken && targetUnitQrToken !== previousUnitQrToken) {
      revalidatePath(buildUnitPortalPath(targetUnitQrToken));
    }

    return NextResponse.json(updatedDevice, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("[API PATCH IoT Device Error]:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui konfigurasi perangkat IoT" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/iot/devices/[id]
 * Khusus DEVELOPER: Menghapus perangkat IoT (misal rusak/perlu diganti)
 * beserta log sensor milik perangkat tersebut agar tidak terbentur FK constraint.
 * Unit tempat perangkat terpasang tetap mempertahankan status hasSensor agar siap dipasangi kit pengganti.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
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
            "Akses ditolak: Hanya role DEVELOPER yang dapat menghapus perangkat IoT",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const { id } = await params;
    if (!id?.trim()) {
      return NextResponse.json(
        { error: "ID perangkat IoT wajib disertakan" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const existingDevice = await prisma.iotDevice.findUnique({
      where: { id },
      include: {
        unit: {
          select: {
            id: true,
            blockCode: true,
            qrToken: true,
          },
        },
      },
    });

    if (!existingDevice) {
      return NextResponse.json(
        { error: "Perangkat IoT tidak ditemukan" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const deletedLogsCount = await prisma.$transaction(async (tx) => {
      const deletedLogs = await tx.sensorLog.deleteMany({
        where: { deviceId: id },
      });
      await tx.iotDevice.delete({
        where: { id },
      });
      return deletedLogs.count;
    });

    revalidatePath("/dashboard/iot");
    revalidatePath("/dashboard/units");
    if (existingDevice.unit?.qrToken) {
      revalidatePath(buildUnitPortalPath(existingDevice.unit.qrToken));
    }

    return NextResponse.json(
      {
        deleted: true,
        id: existingDevice.id,
        deviceCode: existingDevice.deviceCode,
        deletedSensorLogsCount: deletedLogsCount,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("[API DELETE IoT Device Error]:", error);
    return NextResponse.json(
      { error: "Gagal menghapus perangkat IoT" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
