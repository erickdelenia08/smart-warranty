import { NextResponse } from "next/server";
import path from "path";
import fs from "fs/promises";
import crypto from "crypto";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { updateReportSchema } from "@/lib/validations";
import { notifyUnitReportStatusUpdate } from "@/lib/notifications";
import { verifyImageMagicBytes } from "@/lib/upload-security";
import { ReportStatus } from "@/generated/prisma/enums";

const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB

async function saveRepairPhotoFile(
  file: File
): Promise<{ url?: string; error?: string }> {
  const mimeType = file.type;
  const fileExt = ALLOWED_MIME_TYPES[mimeType];

  if (!fileExt) {
    return { error: "Format foto bukti perbaikan harus JPG, PNG, atau WEBP" };
  }

  if (file.size > MAX_FILE_SIZE) {
    return { error: "Ukuran foto bukti perbaikan maksimal adalah 2 MB" };
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (!verifyImageMagicBytes(buffer, mimeType)) {
    return {
      error:
        "Isi file foto bukti perbaikan tidak valid atau tidak sesuai format JPG, PNG, atau WEBP",
    };
  }

  if (process.env.VERCEL === "1") {
    return { url: `data:${mimeType};base64,${buffer.toString("base64")}` };
  }

  try {
    const uploadDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadDir, { recursive: true });

    const uniqueFilename = `${crypto.randomUUID()}${fileExt}`;
    const filePath = path.join(uploadDir, uniqueFilename);
    await fs.writeFile(filePath, buffer);
    return { url: `/uploads/${uniqueFilename}` };
  } catch {
    return { url: `data:${mimeType};base64,${buffer.toString("base64")}` };
  }
}

/**
 * PATCH /api/reports/[id]
 * Memerlukan autentikasi role DEVELOPER atau TEKNISI.
 * Mendukung application/json maupun multipart/form-data (upload/hapus foto bukti perbaikan).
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

    const contentType = request.headers.get("content-type") || "";
    let rawBody: Record<string, unknown> = {};
    let uploadedRepairPhotoUrl: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();

      const getOptionalString = (key: string): string | undefined => {
        if (!formData.has(key)) return undefined;
        const val = formData.get(key);
        return typeof val === "string" ? val : undefined;
      };

      const statusRaw = getOptionalString("status");
      if (statusRaw !== undefined && statusRaw.trim() !== "") {
        rawBody.status = statusRaw.trim();
      }

      const repairNoteRaw = getOptionalString("repairNote");
      if (repairNoteRaw !== undefined) {
        const trimmed = repairNoteRaw.trim();
        rawBody.repairNote = trimmed.length > 0 ? trimmed : null;
      }

      const serviceTypeRaw = getOptionalString("serviceType");
      if (serviceTypeRaw !== undefined && serviceTypeRaw.trim() !== "") {
        rawBody.serviceType = serviceTypeRaw.trim();
      }

      const categoryRaw = getOptionalString("category");
      if (categoryRaw !== undefined && categoryRaw.trim() !== "") {
        rawBody.category = categoryRaw.trim();
      }

      const subIssuesRaw = getOptionalString("subIssues");
      if (subIssuesRaw !== undefined && subIssuesRaw.trim() !== "") {
        rawBody.subIssues = subIssuesRaw.trim();
      }

      const descriptionRaw = getOptionalString("description");
      if (descriptionRaw !== undefined) {
        const trimmed = descriptionRaw.trim();
        rawBody.description = trimmed.length > 0 ? trimmed : null;
      }

      const reporterWaRaw = getOptionalString("reporterWa");
      if (reporterWaRaw !== undefined) {
        const trimmed = reporterWaRaw.trim();
        rawBody.reporterWa = trimmed.length > 0 ? trimmed : null;
      }

      const removeRepairPhotoRaw = getOptionalString("removeRepairPhoto");
      if (removeRepairPhotoRaw === "true") {
        rawBody.removeRepairPhoto = true;
      } else if (removeRepairPhotoRaw === "false") {
        rawBody.removeRepairPhoto = false;
      }

      const repairPhotoEntry = formData.get("repairPhoto");
      if (repairPhotoEntry !== null && repairPhotoEntry !== "") {
        if (!(repairPhotoEntry instanceof File)) {
          return NextResponse.json(
            { error: "Field repairPhoto harus berupa file gambar" },
            { status: 400 }
          );
        }

        if (repairPhotoEntry.size > 0) {
          const uploadResult = await saveRepairPhotoFile(repairPhotoEntry);
          if (uploadResult.error) {
            return NextResponse.json(
              { error: uploadResult.error },
              { status: 400 }
            );
          }
          uploadedRepairPhotoUrl = uploadResult.url;
        }
      }
    } else {
      try {
        const parsed = await request.json();
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return NextResponse.json(
            { error: "Format JSON update tidak valid" },
            { status: 400 }
          );
        }
        rawBody = parsed as Record<string, unknown>;
      } catch {
        return NextResponse.json(
          { error: "Body request bukan JSON yang valid" },
          { status: 400 }
        );
      }
    }

    const validation = updateReportSchema.safeParse(rawBody);

    if (!validation.success) {
      return NextResponse.json(
        {
          error:
            validation.error.issues[0]?.message ||
            "Format data update tidak valid",
        },
        { status: 400 }
      );
    }

    const updateData = validation.data;
    // Format subIssues jika array
    const formattedSubIssues = Array.isArray(updateData.subIssues)
      ? updateData.subIssues.join(", ")
      : updateData.subIssues;

    let nextRepairPhotoUrl: string | null | undefined = undefined;
    if (uploadedRepairPhotoUrl !== undefined) {
      nextRepairPhotoUrl = uploadedRepairPhotoUrl;
    } else if (updateData.removeRepairPhoto === true) {
      nextRepairPhotoUrl = null;
    } else if (updateData.repairPhotoUrl !== undefined) {
      nextRepairPhotoUrl =
        updateData.repairPhotoUrl === "" ? null : updateData.repairPhotoUrl;
    }

    const effectiveStatus = updateData.status ?? existingReport.status;
    const effectiveRepairPhoto =
      nextRepairPhotoUrl !== undefined
        ? nextRepairPhotoUrl
        : existingReport.repairPhotoUrl;

    if (effectiveStatus === ReportStatus.RESOLVED && !effectiveRepairPhoto) {
      return NextResponse.json(
        {
          error:
            "Foto bukti hasil perbaikan wajib diunggah sebelum mengubah status menjadi Selesai",
        },
        { status: 400 }
      );
    }

    const updatedReport = await prisma.damageReport.update({
      where: { id },
      data: {
        ...(updateData.status && { status: updateData.status }),
        ...(updateData.repairNote !== undefined && {
          repairNote: updateData.repairNote,
        }),
        ...(nextRepairPhotoUrl !== undefined && {
          repairPhotoUrl: nextRepairPhotoUrl,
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
      Boolean(updateData.status) && updatedReport.status !== existingReport.status;
    const noteChanged =
      updateData.repairNote !== undefined &&
      updatedReport.repairNote !== existingReport.repairNote;
    const repairPhotoChanged =
      nextRepairPhotoUrl !== undefined &&
      updatedReport.repairPhotoUrl !== existingReport.repairPhotoUrl;

    if (statusChanged || noteChanged || repairPhotoChanged) {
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
