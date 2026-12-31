import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import {
  DEVICE_TOKEN_COOKIE,
  LAST_UNIT_COOKIE,
  enforceWarrantyAccess,
} from "@/lib/unit-access";

async function isAuthorizedForUnit(unitId: string): Promise<boolean> {
  const session = await auth();
  if (
    session?.user?.role === "DEVELOPER" ||
    session?.user?.role === "TEKNISI"
  ) {
    return true;
  }

  const cookieStore = await cookies();
  const deviceToken = cookieStore.get(DEVICE_TOKEN_COOKIE)?.value;
  if (!deviceToken) return false;

  const device = await prisma.unitDeviceAccess.findFirst({
    where: { unitId, deviceToken },
    select: { id: true },
  });

  return Boolean(device);
}

/**
 * GET /api/public/units/[token]/notifications
 * Mengambil 20 notifikasi terbaru untuk ikon lonceng pada halaman penghuni.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const unit = await prisma.unit.findUnique({
      where: { qrToken: token },
      select: { id: true, bastDate: true, warrantyDays: true },
    });

    if (!unit) {
      return NextResponse.json({ error: "Unit tidak ditemukan" }, { status: 404 });
    }

    const session = await auth();
    const isStaff =
      session?.user?.role === "DEVELOPER" || session?.user?.role === "TEKNISI";
    const warrantyGate = await enforceWarrantyAccess(unit);
    if (!isStaff && warrantyGate.expired) {
      const response = NextResponse.json(
        {
          error: "Masa garansi unit telah berakhir. Akses portal penghuni telah ditutup otomatis.",
          warrantyExpired: true,
        },
        { status: 403 }
      );
      response.cookies.delete(DEVICE_TOKEN_COOKIE);
      response.cookies.delete(LAST_UNIT_COOKIE);
      return response;
    }

    if (!(await isAuthorizedForUnit(unit.id))) {
      return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
    }

    const [notifications, unreadCount] = await Promise.all([
      prisma.unitNotification.findMany({
        where: { unitId: unit.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.unitNotification.count({
        where: { unitId: unit.id, isRead: false },
      }),
    ]);

    return NextResponse.json(
      {
        notifications,
        unreadCount,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[API Unit Notifications GET Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil notifikasi" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/public/units/[token]/notifications
 * Menandai semua notifikasi (atau satu ID spesifik) sebagai sudah dibaca.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const unit = await prisma.unit.findUnique({
      where: { qrToken: token },
      select: { id: true, bastDate: true, warrantyDays: true },
    });

    if (!unit) {
      return NextResponse.json({ error: "Unit tidak ditemukan" }, { status: 404 });
    }

    const session = await auth();
    const isStaff =
      session?.user?.role === "DEVELOPER" || session?.user?.role === "TEKNISI";
    const warrantyGate = await enforceWarrantyAccess(unit);
    if (!isStaff && warrantyGate.expired) {
      const response = NextResponse.json(
        {
          error: "Masa garansi unit telah berakhir. Akses portal penghuni telah ditutup otomatis.",
          warrantyExpired: true,
        },
        { status: 403 }
      );
      response.cookies.delete(DEVICE_TOKEN_COOKIE);
      response.cookies.delete(LAST_UNIT_COOKIE);
      return response;
    }

    if (!(await isAuthorizedForUnit(unit.id))) {
      return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
    }

    let notificationId: string | undefined;
    try {
      const body = await request.json();
      if (typeof body?.id === "string") {
        notificationId = body.id;
      }
    } catch {
      // Tandai semua dibaca jika body kosong
    }

    if (notificationId) {
      await prisma.unitNotification.updateMany({
        where: { id: notificationId, unitId: unit.id },
        data: { isRead: true },
      });
    } else {
      await prisma.unitNotification.updateMany({
        where: { unitId: unit.id, isRead: false },
        data: { isRead: true },
      });
    }

    const unreadCount = await prisma.unitNotification.count({
      where: { unitId: unit.id, isRead: false },
    });

    return NextResponse.json({ success: true, unreadCount });
  } catch (error) {
    console.error("[API Unit Notifications PATCH Error]:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui status notifikasi" },
      { status: 500 }
    );
  }
}
