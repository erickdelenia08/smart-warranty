import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { updateReportSchema } from "@/lib/validations";
import { notifyUnitReportStatusUpdate } from "@/lib/notifications";

/**
 * PATCH /api/reports/[id]
 * Memerlukan autentikasi role DEVELOPER atau TEKNISI.
 * Mengupdate status, repairNote, dsb.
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

    const role = session.user.role;
    if (role !== "DEVELOPER" && role !== "TEKNISI") {
      return NextResponse.json(
        { error: "Akses ditolak: role tidak memiliki wewenang" },
        { status: 403 }
      );
    }

    const { id } = await params;
    if (!id) {
      return NextResponse.json(
        { error: "ID laporan kerusakan wajib disertakan" },
        { status: 400 }
      );
    }

    const existingReport = await prisma.damageReport.findUnique({
      where: { id },
    });

    if (!existingReport) {
      return NextResponse.json(
        { error: "Laporan kerusakan tidak ditemukan" },
        { status: 404 }
      );
    }

    const body = await request.json();
    const validation = updateReportSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error:
            validation.error.issues[0]?.message || "Format data update tidak valid",
        },
        { status: 400 }
      );
    }

    const updateData = validation.data;
    // Format subIssues jika array
    const formattedSubIssues =
      Array.isArray(updateData.subIssues)
        ? updateData.subIssues.join(", ")
        : updateData.subIssues;

    const updatedReport = await prisma.damageReport.update({
      where: { id },
      data: {
        ...(updateData.status && { status: updateData.status }),
        ...(updateData.repairNote !== undefined && {
          repairNote: updateData.repairNote,
        }),
        ...(updateData.serviceType && { serviceType: updateData.serviceType }),
        ...(updateData.category && { category: updateData.category }),
        ...(formattedSubIssues && { subIssues: formattedSubIssues }),
        ...(updateData.description !== undefined && {
          description: updateData.description,
        }),
        ...(updateData.photoUrl !== undefined && {
          photoUrl: updateData.photoUrl,
        }),
        ...(updateData.reporterWa !== undefined && {
          reporterWa: updateData.reporterWa,
        }),
      },
      include: {
        unit: true,
      },
    });

    const statusChanged =
      updateData.status && updateData.status !== existingReport.status;
    const noteChanged =
      updateData.repairNote !== undefined &&
      updateData.repairNote !== existingReport.repairNote;

    if (statusChanged || noteChanged) {
      // Await agar Vercel Serverless tidak membekukan proses sebelum push terkirim
      // (mencegah notifikasi tertunda 1 langkah ke request berikutnya)
      try {
        await notifyUnitReportStatusUpdate(updatedReport.unitId, {
          id: updatedReport.id,
          category: updatedReport.category,
          customCategory: updatedReport.customCategory,
          status: updatedReport.status,
          repairNote: updatedReport.repairNote,
        });
      } catch (err) {
        console.error("[Report Update Notify Error]:", err);
      }
    }

    return NextResponse.json(updatedReport);
  } catch (error) {
    console.error("[API PATCH Report Error]:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui laporan kerusakan" },
      { status: 500 }
    );
  }
}
