import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { updateUnitOwnerSchema } from "@/lib/validations";
import {
  UNIT_ROW_INCLUDE,
  NO_STORE_HEADERS,
  buildUnitPortalPath,
  formatUnitRowItem,
  safeParseJsonBody,
} from "@/lib/units";

/**
 * PATCH /api/units/[id]
 * Memerlukan autentikasi role DEVELOPER.
 * STRICT: Hanya memperbarui kolom `ownerName` (nama pemilik).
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
            "Akses ditolak: Hanya role DEVELOPER yang dapat mengelola unit",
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

    const validation = updateUnitOwnerSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      const hasUnrecognizedKeys = validation.error.issues.some(
        (issue) => issue.code === "unrecognized_keys"
      );

      return NextResponse.json(
        {
          error: hasUnrecognizedKeys
            ? "Hanya field nama pemilik (ownerName) yang diperbolehkan untuk diubah"
            : validation.error.issues[0]?.message ||
              "Format data nama pemilik tidak valid",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const existing = await prisma.unit.findUnique({
      where: { id },
      select: { id: true, qrToken: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Unit properti tidak ditemukan" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const updatedUnit = await prisma.unit.update({
      where: { id },
      data: { ownerName: validation.data.ownerName },
      include: UNIT_ROW_INCLUDE,
    });

    revalidatePath("/dashboard/units");
    revalidatePath(buildUnitPortalPath(updatedUnit.qrToken));

    return NextResponse.json(formatUnitRowItem(updatedUnit), {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    console.error("[API PATCH Unit Owner Error]:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui nama pemilik unit" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * DELETE /api/units/[id]
 * Khusus role DEVELOPER (Pilihan A — audit retensi):
 * - Jika unit memiliki >= 1 laporan kerusakan: tolak dengan HTTP 409.
 * - Jika 0 laporan: lepas IotDevice (unitId = null), hapus sensorLogs & aiInsights, lalu hapus unit dalam $transaction.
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
            "Akses ditolak: Hanya role DEVELOPER yang dapat menghapus unit",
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

    const existing = await prisma.unit.findUnique({
      where: { id },
      select: { id: true, blockCode: true, qrToken: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Unit properti tidak ditemukan" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const reportCount = await prisma.damageReport.count({
      where: { unitId: id },
    });

    if (reportCount > 0) {
      return NextResponse.json(
        {
          error: `Unit Blok ${existing.blockCode} tidak dapat dihapus karena sudah memiliki ${reportCount} riwayat laporan kerusakan demi kepentingan arsip garansi.`,
          reportCount,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.iotDevice.updateMany({
        where: { unitId: id },
        data: { unitId: null },
      });
      await tx.sensorLog.deleteMany({
        where: { unitId: id },
      });
      await tx.aiRecommendation.deleteMany({
        where: { unitId: id },
      });
      await tx.unit.delete({
        where: { id },
      });
    });

    revalidatePath("/dashboard/units");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/iot");
    revalidatePath(buildUnitPortalPath(existing.qrToken));

    return NextResponse.json(
      { deleted: true, id },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("[API DELETE Unit Error]:", error);
    return NextResponse.json(
      { error: "Gagal menghapus unit properti" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
