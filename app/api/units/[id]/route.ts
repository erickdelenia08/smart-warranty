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
