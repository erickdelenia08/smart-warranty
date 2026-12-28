import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { reassignDeviceSchema } from "@/lib/validations";
import { DeviceMode } from "@/generated/prisma/enums";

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
