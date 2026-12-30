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
    });

    if (!existingDevice) {
      return NextResponse.json(
        { error: "Perangkat IoT tidak ditemukan" },
        { status: 404 }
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
        { status: 400 }
      );
    }

    const { unitId, mode, isActive } = validation.data;

    // Jika unitId diisi (bukan null), pastikan unit ada
    if (unitId) {
      const targetUnit = await prisma.unit.findUnique({
        where: { id: unitId },
      });

      if (!targetUnit) {
        return NextResponse.json(
          { error: "Unit tujuan tidak ditemukan" },
          { status: 404 }
        );
      }
    }

    const updatedDevice = await prisma.iotDevice.update({
      where: { id },
      data: {
        unitId: unitId !== undefined ? unitId : existingDevice.unitId,
        ...(mode && { mode: mode as DeviceMode }),
        ...(isActive !== undefined && { isActive }),
      },
      include: {
        unit: true,
      },
    });

    return NextResponse.json(updatedDevice);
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
