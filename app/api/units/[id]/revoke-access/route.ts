import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { revokeUnitAccessSchema } from "@/lib/validations";
import {
  UNIT_ROW_INCLUDE,
  NO_STORE_HEADERS,
  RevokeUnitAccessResponse,
  buildUnitPortalPath,
  formatUnitRowItem,
  generateUnitQrToken,
  isPrismaUniqueConstraintError,
  normalizeOwnerName,
  safeParseJsonBody,
} from "@/lib/units";

/**
 * POST /api/units/[id]/revoke-access
 * Memerlukan autentikasi role DEVELOPER.
 * Merotasi `qrToken` unit (membatalkan akses penghuni lama secara instan) dan
 * mengosongkan atau mengganti `ownerName` tanpa menghapus data relasi unit.
 */
export async function POST(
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

    const parsedBody = await safeParseJsonBody(request, { allowEmpty: true });
    if (!parsedBody.ok) {
      return NextResponse.json(
        { error: "Format JSON request tidak valid" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const validation = revokeUnitAccessSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      const hasUnrecognizedKeys = validation.error.issues.some(
        (issue) => issue.code === "unrecognized_keys"
      );

      return NextResponse.json(
        {
          error: hasUnrecognizedKeys
            ? "Field request tidak dikenali untuk pencabutan akses unit"
            : validation.error.issues[0]?.message ||
              "Format data pencabutan akses tidak valid",
        },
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

    const oldQrToken = existing.qrToken;
    let newQrToken = "";

    for (let attempt = 0; attempt < 3; attempt++) {
      const candidate = generateUnitQrToken(existing.blockCode, oldQrToken);
      const collision = await prisma.unit.findUnique({
        where: { qrToken: candidate },
        select: { id: true },
      });
      if (!collision) {
        newQrToken = candidate;
        break;
      }
    }

    if (!newQrToken) {
      return NextResponse.json(
        { error: "Gagal menghasilkan token QR unik baru. Silakan coba lagi." },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const nextOwnerName =
      validation.data.ownerAction === "REPLACE"
        ? normalizeOwnerName(validation.data.newOwnerName)
        : null;

    const [, , updatedUnit] = await prisma.$transaction([
      prisma.unitDeviceAccess.deleteMany({
        where: { unitId: id },
      }),
      prisma.damageReport.updateMany({
        where: { unitId: id, reporterWa: { not: null } },
        data: { reporterWa: null },
      }),
      prisma.unit.update({
        where: { id },
        data: {
          qrToken: newQrToken,
          ownerName: nextOwnerName,
          notificationEmail: null,
        },
        include: UNIT_ROW_INCLUDE,
      }),
    ]);

    revalidatePath("/dashboard/units");
    revalidatePath(buildUnitPortalPath(oldQrToken));
    revalidatePath(buildUnitPortalPath(newQrToken));

    const responsePayload: RevokeUnitAccessResponse = {
      unit: formatUnitRowItem(updatedUnit),
      previousQrTokenRevoked: true,
    };

    return NextResponse.json(responsePayload, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      return NextResponse.json(
        { error: "Terjadi konflik token QR baru. Silakan coba lagi." },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    console.error("[API POST Revoke Unit Access Error]:", error);
    return NextResponse.json(
      { error: "Gagal mencabut hak akses penghuni unit" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
