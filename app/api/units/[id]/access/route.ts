import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { MAX_DEVICES_PER_UNIT } from "@/lib/unit-access";

/**
 * GET /api/units/[id]/access
 * Khusus DEVELOPER: Melihat daftar perangkat penghuni yang terdaftar pada unit (maks 4).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "DEVELOPER") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const devices = await prisma.unitDeviceAccess.findMany({
      where: { unitId: id },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        label: true,
        email: true,
        lastSeenAt: true,
        createdAt: true,
        pushEndpoint: true,
      },
    });

    return NextResponse.json({
      maxDevices: MAX_DEVICES_PER_UNIT,
      devices: devices.map((d) => ({
        id: d.id,
        label: d.label,
        email: d.email,
        hasPush: Boolean(d.pushEndpoint),
        lastSeenAt: d.lastSeenAt,
        createdAt: d.createdAt,
      })),
    });
  } catch (error) {
    console.error("[API Admin Unit Access GET Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data perangkat unit" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/units/[id]/access
 * Khusus DEVELOPER: Menghapus satu slot perangkat (?accessId=...) atau mereset semua slot unit.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "DEVELOPER") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const accessId = searchParams.get("accessId");

    if (accessId) {
      await prisma.unitDeviceAccess.deleteMany({
        where: { id: accessId, unitId: id },
      });
    } else {
      await prisma.unitDeviceAccess.deleteMany({
        where: { unitId: id },
      });
    }

    const activeCount = await prisma.unitDeviceAccess.count({
      where: { unitId: id },
    });

    return NextResponse.json({
      success: true,
      activeCount,
      maxDevices: MAX_DEVICES_PER_UNIT,
    });
  } catch (error) {
    console.error("[API Admin Unit Access DELETE Error]:", error);
    return NextResponse.json(
      { error: "Gagal mereset akses perangkat unit" },
      { status: 500 }
    );
  }
}
