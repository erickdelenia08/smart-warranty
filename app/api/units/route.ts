import { NextResponse } from "next/server";
import crypto from "crypto";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { createUnitSchema } from "@/lib/validations";
import { getWarrantyStatus } from "@/lib/constants";

/**
 * GET /api/units
 * Memerlukan autentikasi role DEVELOPER.
 * Mengembalikan seluruh unit, jumlah laporan kerusakan, dan perangkat IoT terpasang.
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.user.role !== "DEVELOPER") {
      return NextResponse.json(
        { error: "Akses ditolak: Hanya role DEVELOPER yang dapat mengakses unit" },
        { status: 403 }
      );
    }

    const units = await prisma.unit.findMany({
      include: {
        devices: {
          where: { isActive: true },
          select: {
            id: true,
            deviceCode: true,
            mode: true,
            isActive: true,
            lastSeenAt: true,
          },
        },
        _count: {
          select: {
            reports: true,
            sensorLogs: true,
            deviceAccesses: true,
          },
        },
      },
      orderBy: { blockCode: "asc" },
    });

    const enrichedUnits = units.map((unit) => ({
      ...unit,
      warranty: getWarrantyStatus(unit.bastDate, unit.warrantyDays),
    }));

    return NextResponse.json(enrichedUnits);
  } catch (error) {
    console.error("[API GET Units Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil daftar unit" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/units
 * Memerlukan autentikasi role DEVELOPER.
 * Menambah unit baru dengan qrToken acak aman.
 */
export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.user.role !== "DEVELOPER") {
      return NextResponse.json(
        { error: "Akses ditolak: Hanya role DEVELOPER yang dapat menambah unit" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const validation = createUnitSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error:
            validation.error.issues[0]?.message || "Format data unit tidak valid",
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Cek apakah kode blok sudah digunakan
    const existing = await prisma.unit.findUnique({
      where: { blockCode: data.blockCode },
    });

    if (existing) {
      return NextResponse.json(
        { error: `Unit dengan kode blok ${data.blockCode} sudah terdaftar` },
        { status: 409 }
      );
    }

    // Generate qrToken acak jika tidak disediakan
    const randomHex = crypto.randomBytes(6).toString("hex");
    const sanitizedBlock = data.blockCode.toLowerCase().replace(/[^a-z0-9]/g, "-");
    const qrToken = data.qrToken?.trim() || `unit-${sanitizedBlock}-${randomHex}`;

    const newUnit = await prisma.unit.create({
      data: {
        blockCode: data.blockCode,
        cluster: data.cluster,
        houseType: data.houseType,
        qrToken,
        ownerName: data.ownerName || null,
        bastDate: data.bastDate,
        warrantyDays: data.warrantyDays ?? 100,
      },
    });

    return NextResponse.json(newUnit, { status: 201 });
  } catch (error) {
    console.error("[API POST Units Error]:", error);
    return NextResponse.json(
      { error: "Gagal menambahkan unit baru" },
      { status: 500 }
    );
  }
}
