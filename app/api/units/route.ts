import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { createUnitSchema } from "@/lib/validations";
import {
  UNIT_ROW_INCLUDE,
  NO_STORE_HEADERS,
  buildUnitPortalPath,
  formatUnitRowItem,
  generateUnitQrToken,
  isPrismaUniqueConstraintError,
  normalizeOwnerName,
  safeParseJsonBody,
} from "@/lib/units";
import { purgeExpiredUnitsDeviceAccess } from "@/lib/unit-access";

/**
 * GET /api/units
 * Memerlukan autentikasi role DEVELOPER.
 * Mengembalikan seluruh unit dalam format Canonical UnitRowItem.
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
            "Akses ditolak: Hanya role DEVELOPER yang dapat mengelola unit",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const units = await prisma.unit.findMany({
      include: UNIT_ROW_INCLUDE,
      orderBy: { blockCode: "asc" },
    });

    const purgedCount = await purgeExpiredUnitsDeviceAccess(units);
    const freshUnits =
      purgedCount > 0
        ? await prisma.unit.findMany({
            include: UNIT_ROW_INCLUDE,
            orderBy: { blockCode: "asc" },
          })
        : units;

    const enrichedUnits = freshUnits.map((unit) => formatUnitRowItem(unit));

    return NextResponse.json(enrichedUnits, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("[API GET Units Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil daftar unit" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * POST /api/units
 * Memerlukan autentikasi role DEVELOPER.
 * Menambah unit baru dengan qrToken CSPRNG 96-bit aman dan mengembalikan UnitRowItem lengkap.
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
            "Akses ditolak: Hanya role DEVELOPER yang dapat mengelola unit",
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

    const validation = createUnitSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      return NextResponse.json(
        {
          error:
            validation.error.issues[0]?.message ||
            "Format data unit tidak valid",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const data = validation.data;

    // Cek apakah kode blok sudah digunakan
    const existingBlock = await prisma.unit.findUnique({
      where: { blockCode: data.blockCode },
      select: { id: true },
    });

    if (existingBlock) {
      return NextResponse.json(
        { error: `Unit dengan kode blok ${data.blockCode} sudah terdaftar` },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    // Tentukan qrToken: gunakan custom token (jika unik) atau generate CSPRNG 96-bit
    let qrToken = "";
    const customQrToken = data.qrToken?.trim() ?? "";

    if (customQrToken.length > 0) {
      const existingToken = await prisma.unit.findUnique({
        where: { qrToken: customQrToken },
        select: { id: true },
      });

      if (existingToken) {
        return NextResponse.json(
          { error: "Token QR tersebut sudah digunakan oleh unit lain" },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }

      qrToken = customQrToken;
    } else {
      for (let attempt = 0; attempt < 3; attempt++) {
        const candidate = generateUnitQrToken(data.blockCode);
        const collision = await prisma.unit.findUnique({
          where: { qrToken: candidate },
          select: { id: true },
        });
        if (!collision) {
          qrToken = candidate;
          break;
        }
      }

      if (!qrToken) {
        return NextResponse.json(
          { error: "Gagal menghasilkan token QR unik. Silakan coba lagi." },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
    }

    // Jika memakai sensor dan memilih perangkat IoT standby, validasi ketersediaan perangkat
    if (data.hasSensor && data.deviceId) {
      const standbyDevice = await prisma.iotDevice.findUnique({
        where: { id: data.deviceId },
        select: { id: true, unitId: true },
      });

      if (!standbyDevice) {
        return NextResponse.json(
          { error: "Perangkat IoT yang dipilih tidak ditemukan" },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      if (standbyDevice.unitId) {
        return NextResponse.json(
          { error: "Perangkat IoT yang dipilih sudah terpasang di unit lain" },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
    }

    const newUnit = await prisma.$transaction(async (tx) => {
      const created = await tx.unit.create({
        data: {
          blockCode: data.blockCode,
          cluster: data.cluster,
          houseType: data.houseType,
          qrToken,
          ownerName: normalizeOwnerName(data.ownerName),
          hasSensor: data.hasSensor,
          bastDate: data.bastDate,
          warrantyDays: data.warrantyDays,
        },
      });

      if (data.hasSensor && data.deviceId) {
        await tx.iotDevice.update({
          where: { id: data.deviceId },
          data: {
            unitId: created.id,
            isActive: true,
          },
        });
      }

      return tx.unit.findUniqueOrThrow({
        where: { id: created.id },
        include: UNIT_ROW_INCLUDE,
      });
    });

    revalidatePath("/dashboard/units");
    revalidatePath("/dashboard/iot");
    revalidatePath(buildUnitPortalPath(newUnit.qrToken));

    return NextResponse.json(formatUnitRowItem(newUnit), {
      status: 201,
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      return NextResponse.json(
        { error: "Kode blok atau token QR sudah terdaftar" },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    console.error("[API POST Units Error]:", error);
    return NextResponse.json(
      { error: "Gagal menambahkan unit baru" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
