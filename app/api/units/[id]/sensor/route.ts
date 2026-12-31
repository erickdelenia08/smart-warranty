import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { updateUnitSensorSchema } from "@/lib/validations";
import {
  UNIT_ROW_INCLUDE,
  NO_STORE_HEADERS,
  buildUnitPortalPath,
  formatUnitRowItem,
  safeParseJsonBody,
} from "@/lib/units";

/**
 * PATCH /api/units/[id]/sensor
 * Khusus DEVELOPER: Mengubah status unit memakai sensor IoT atau tidak (serta memasang/melepas kit standby).
 */
export async function PATCH(
  request: Request,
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
            "Akses ditolak: Hanya role DEVELOPER yang dapat mengubah pengaturan sensor unit",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const { id } = await params;
    if (!id?.trim()) {
      return NextResponse.json(
        { error: "ID unit wajib disertakan" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const parsedBody = await safeParseJsonBody(request);
    if (!parsedBody.ok) {
      return NextResponse.json(
        { error: "Format JSON request tidak valid" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const validation = updateUnitSensorSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      return NextResponse.json(
        {
          error:
            validation.error.issues[0]?.message ||
            "Format data pengaturan sensor tidak valid",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { hasSensor, deviceId } = validation.data;

    const existingUnit = await prisma.unit.findUnique({
      where: { id },
      select: { id: true, qrToken: true },
    });

    if (!existingUnit) {
      return NextResponse.json(
        { error: "Unit properti tidak ditemukan" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (hasSensor && deviceId) {
      const targetDevice = await prisma.iotDevice.findUnique({
        where: { id: deviceId },
        select: { id: true, unitId: true },
      });

      if (!targetDevice) {
        return NextResponse.json(
          { error: "Perangkat IoT tidak ditemukan" },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      if (targetDevice.unitId && targetDevice.unitId !== id) {
        return NextResponse.json(
          { error: "Perangkat IoT tersebut sudah terpasang pada unit lain" },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
    }

    const updatedUnit = await prisma.$transaction(async (tx) => {
      await tx.unit.update({
        where: { id },
        data: { hasSensor },
      });

      if (!hasSensor) {
        // Jika sensor dimatikan, kembalikan perangkat yang terpasang ke status standby
        await tx.iotDevice.updateMany({
          where: { unitId: id },
          data: { unitId: null },
        });
      } else if (deviceId) {
        await tx.iotDevice.update({
          where: { id: deviceId },
          data: {
            unitId: id,
            isActive: true,
          },
        });
      }

      return tx.unit.findUniqueOrThrow({
        where: { id },
        include: UNIT_ROW_INCLUDE,
      });
    });

    const standbyDevices = await prisma.iotDevice.findMany({
      where: { unitId: null, isActive: true },
      select: { id: true, deviceCode: true, mode: true },
      orderBy: { deviceCode: "asc" },
    });

    revalidatePath("/dashboard/units");
    revalidatePath("/dashboard/iot");
    revalidatePath(buildUnitPortalPath(updatedUnit.qrToken));

    return NextResponse.json(
      {
        unit: formatUnitRowItem(updatedUnit),
        standbyDevices,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("[API PATCH Unit Sensor Error]:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui status sensor unit" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
