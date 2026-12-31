import { NextResponse } from "next/server";
import path from "path";
import fs from "fs/promises";
import crypto from "crypto";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import {
  REPORT_UNIT_INCLUDE,
  toDashboardReport,
} from "@/lib/report-list";
import { updateReportSchema, validateReportTransition } from "@/lib/validations";
import { notifyUnitReportStatusUpdate } from "@/lib/notifications";
import { NO_STORE_HEADERS } from "@/lib/units";
import { verifyImageMagicBytes } from "@/lib/upload-security";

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
 * GET /api/reports/[id]
 * Memerlukan autentikasi role DEVELOPER atau TEKNISI.
 * Detail satu laporan, termasuk isi foto (tidak ikut di daftar).
 */
export async function GET(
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

    const role = session.user.role;
    if (role !== "DEVELOPER" && role !== "TEKNISI") {
      return NextResponse.json(
        { error: "Akses ditolak: role tidak memiliki wewenang" },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const { id } = await params;
    const report = await prisma.damageReport.findUnique({
      where: { id },
      include: REPORT_UNIT_INCLUDE,
    });

    if (!report) {
      return NextResponse.json(
        { error: "Laporan kerusakan tidak ditemukan" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        ...toDashboardReport(report, {
          hasPhoto: Boolean(report.photoUrl),
          hasRepairPhoto: Boolean(report.repairPhotoUrl),
        }),
        photoUrl: report.photoUrl,
        repairPhotoUrl: report.repairPhotoUrl,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("[API GET Report Detail Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil detail laporan" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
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

      const technicianNameRaw = getOptionalString("technicianName");
      if (technicianNameRaw !== undefined) {
        const trimmed = technicianNameRaw.trim();
        rawBody.technicianName = trimmed.length > 0 ? trimmed : null;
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

    const normalizedTechnicianName =
      updateData.technicianName !== undefined
        ? updateData.technicianName && updateData.technicianName.trim().length > 0
          ? updateData.technicianName.trim()
          : null
        : undefined;

    const nextStatus = updateData.status ?? existingReport.status;
    const effectiveTechnicianName =
      normalizedTechnicianName !== undefined
        ? normalizedTechnicianName
        : existingReport.technicianName;
    const effectiveRepairPhotoUrl =
      nextRepairPhotoUrl !== undefined
        ? nextRepairPhotoUrl
        : existingReport.repairPhotoUrl;

    // Tegakkan transisi status 1-arah strict di server (termasuk wajib foto saat Selesai)
    const transitionCheck = validateReportTransition({
      currentStatus: existingReport.status,
      nextStatus,
      technicianName: effectiveTechnicianName,
      hasRepairPhoto: Boolean(
        effectiveRepairPhotoUrl && effectiveRepairPhotoUrl.trim().length > 0
      ),
    });

    if (!transitionCheck.valid) {
      return NextResponse.json(
        { error: transitionCheck.error },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const updatedReportRaw = await prisma.damageReport.update({
      where: { id },
      data: {
        ...(updateData.status && { status: updateData.status }),
        ...(normalizedTechnicianName !== undefined && {
          technicianName: normalizedTechnicianName,
        }),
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
      include: REPORT_UNIT_INCLUDE,
    });

    const statusChanged =
      Boolean(updateData.status) &&
      updatedReportRaw.status !== existingReport.status;
    const noteChanged =
      updateData.repairNote !== undefined &&
      updatedReportRaw.repairNote !== existingReport.repairNote;
    const repairPhotoChanged =
      nextRepairPhotoUrl !== undefined &&
      updatedReportRaw.repairPhotoUrl !== existingReport.repairPhotoUrl;

    if (statusChanged || noteChanged || repairPhotoChanged) {
      // Await agar Vercel Serverless tidak membekukan proses sebelum push terkirim
      // (mencegah notifikasi tertunda 1 langkah ke request berikutnya)
      try {
        await notifyUnitReportStatusUpdate(updatedReportRaw.unitId, {
          id: updatedReportRaw.id,
          category: updatedReportRaw.category,
          customCategory: updatedReportRaw.customCategory,
          status: updatedReportRaw.status,
          repairNote: updatedReportRaw.repairNote,
        });
      } catch (err) {
        console.error("[Report Update Notify Error]:", err);
      }
    }

    const responsePayload = {
      ...toDashboardReport(updatedReportRaw, {
        hasPhoto: Boolean(updatedReportRaw.photoUrl),
        hasRepairPhoto: Boolean(updatedReportRaw.repairPhotoUrl),
      }),
      photoUrl: updatedReportRaw.photoUrl,
      repairPhotoUrl: updatedReportRaw.repairPhotoUrl,
    };

    return NextResponse.json(responsePayload, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("[API PATCH Report Error]:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui laporan kerusakan" },
      { status: 500 }
    );
  }
}
