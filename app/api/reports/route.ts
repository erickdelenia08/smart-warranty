import { after, NextResponse } from "next/server";
import { cookies } from "next/headers";
import path from "path";
import fs from "fs/promises";
import crypto from "crypto";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { getPlainLanguageSensorHint, getWarrantyStatus } from "@/lib/constants";
import { generateUnitAiInsight } from "@/lib/ai";
import { notifyStaffNewReport } from "@/lib/notifications";
import {
  DEVICE_TOKEN_COOKIE,
  LAST_UNIT_COOKIE,
  enforceWarrantyAccess,
} from "@/lib/unit-access";
import { verifyImageMagicBytes } from "@/lib/upload-security";
import { DamageCategory, ReportStatus, ServiceType, Prisma } from "@/generated/prisma/client";

export const maxDuration = 60;

// MIME type foto yang diizinkan & batas ukuran (2 MB)
const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB

/**
 * GET /api/reports
 * Memerlukan autentikasi role DEVELOPER atau TEKNISI.
 * Mendukung filter query: category, status, serviceType, search
 */
export async function GET(request: Request) {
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

    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const status = searchParams.get("status");
    const serviceType = searchParams.get("serviceType");
    const search = searchParams.get("search")?.trim();

    const where: Prisma.DamageReportWhereInput = {};

    if (category && Object.values(DamageCategory).includes(category as DamageCategory)) {
      where.category = category as DamageCategory;
    }

    if (status && Object.values(ReportStatus).includes(status as ReportStatus)) {
      where.status = status as ReportStatus;
    }

    if (serviceType && Object.values(ServiceType).includes(serviceType as ServiceType)) {
      where.serviceType = serviceType as ServiceType;
    }

    if (search) {
      where.OR = [
        { unit: { blockCode: { contains: search } } },
        { customCategory: { contains: search } },
        { description: { contains: search } },
        { subIssues: { contains: search } },
        { reporterWa: { contains: search } },
        { technicianName: { contains: search } },
      ];
    }

    const reportsRaw = await prisma.damageReport.findMany({
      where,
      include: {
        unit: {
          select: {
            id: true,
            blockCode: true,
            cluster: true,
            houseType: true,
            ownerName: true,
            hasSensor: true,
            devices: {
              where: { isActive: true },
              select: { id: true },
            },
            sensorLogs: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: {
                temperature: true,
                humidity: true,
                gasLevel: true,
                alertLevel: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const reports = reportsRaw.map((r) => {
      const hasIot = r.unit.hasSensor || r.unit.devices.length > 0;
      const latestSensor = r.unit.sensorLogs[0] ?? null;
      return {
        id: r.id,
        unitId: r.unitId,
        category: r.category,
        customCategory: r.customCategory,
        subIssues: r.subIssues,
        description: r.description,
        photoUrl: r.photoUrl,
        repairPhotoUrl: r.repairPhotoUrl,
        reporterWa: r.reporterWa,
        serviceType: r.serviceType,
        status: r.status,
        technicianName: r.technicianName,
        repairNote: r.repairNote,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        sensorHint: getPlainLanguageSensorHint(latestSensor, hasIot),
        unit: {
          id: r.unit.id,
          blockCode: r.unit.blockCode,
          cluster: r.unit.cluster,
          houseType: r.unit.houseType,
          ownerName: r.unit.ownerName,
        },
      };
    });

    return NextResponse.json(reports, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[API GET Reports Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil daftar laporan" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/reports
 * Publik (tanpa auth), divalidasi via qrToken unit.
 * Menerima multipart/form-data untuk upload foto komplain.
 */
export async function POST(request: Request) {
  try {
    const formData = await request.formData();

    const qrToken = formData.get("qrToken") as string | null;
    const categoryRaw = formData.get("category") as string | null;
    const customCategoryRaw = (formData.get("customCategory") as string | null)?.trim() || null;
    const subIssuesRaw = formData.get("subIssues") as string | null;
    const description = (formData.get("description") as string | null)?.trim() || null;
    const reporterWa = (formData.get("reporterWa") as string | null)?.trim() || null;
    const photoFile = formData.get("photo") as File | null;

    if (!qrToken) {
      return NextResponse.json(
        { error: "qrToken unit wajib disertakan" },
        { status: 400 }
      );
    }

    // 1. Cari Unit
    const unit = await prisma.unit.findUnique({
      where: { qrToken },
    });

    if (!unit) {
      return NextResponse.json(
        { error: "Unit properti tidak valid atau tidak ditemukan" },
        { status: 404 }
      );
    }

    // Isolasi akses: hanya Staff login atau perangkat penghuni terdaftar pada unit ini yang boleh mengirim laporan
    const session = await auth();
    const isStaff =
      session?.user?.role === "DEVELOPER" || session?.user?.role === "TEKNISI";

    // Jika masa garansi habis, otomatis hapus seluruh perangkat penghuni & tutup pengajuan laporan penghuni
    const warrantyGate = await enforceWarrantyAccess(unit);
    if (!isStaff && warrantyGate.expired) {
      const response = NextResponse.json(
        {
          error:
            "Masa garansi unit telah berakhir. Akses portal penghuni telah ditutup otomatis.",
          warrantyExpired: true,
        },
        { status: 403 }
      );
      response.cookies.delete(DEVICE_TOKEN_COOKIE);
      response.cookies.delete(LAST_UNIT_COOKIE);
      return response;
    }

    if (!isStaff) {
      const cookieStore = await cookies();
      const deviceToken = cookieStore.get(DEVICE_TOKEN_COOKIE)?.value;
      const authorizedDevice = deviceToken
        ? await prisma.unitDeviceAccess.findFirst({
            where: { unitId: unit.id, deviceToken },
            select: { id: true },
          })
        : null;

      if (!authorizedDevice) {
        return NextResponse.json(
          { error: "Akses ditolak: Anda hanya dapat mengirim laporan untuk rumah Anda sendiri" },
          { status: 403 }
        );
      }
    }

    // 2. Validasi Kategori
    if (!categoryRaw || !Object.values(DamageCategory).includes(categoryRaw as DamageCategory)) {
      return NextResponse.json(
        { error: "Kategori kerusakan tidak valid" },
        { status: 400 }
      );
    }
    const category = categoryRaw as DamageCategory;

    if (category === DamageCategory.LAINNYA && (!customCategoryRaw || customCategoryRaw.length < 2)) {
      return NextResponse.json(
        { error: "Tuliskan nama area/jenis kerusakan sendiri (minimal 2 karakter)" },
        { status: 400 }
      );
    }
    const customCategory =
      category === DamageCategory.LAINNYA
        ? customCategoryRaw!.slice(0, 80)
        : null;

    // 3. Validasi Gejala (subIssues)
    if (!subIssuesRaw || subIssuesRaw.trim().length === 0) {
      return NextResponse.json(
        { error: "Minimal pilih satu gejala kerusakan" },
        { status: 400 }
      );
    }
    const subIssues = subIssuesRaw.trim();

    // 4. Wajib Unggah Foto Bukti Kerusakan + Verifikasi Magic Bytes
    if (!photoFile || photoFile.size === 0) {
      return NextResponse.json(
        { error: "Foto bukti kerusakan wajib diunggah" },
        { status: 400 }
      );
    }

    const mimeType = photoFile.type;
    const fileExt = ALLOWED_MIME_TYPES[mimeType];

    if (!fileExt) {
      return NextResponse.json(
        { error: "Format foto harus JPG, PNG, atau WEBP" },
        { status: 400 }
      );
    }

    if (photoFile.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "Ukuran foto maksimal adalah 2 MB" },
        { status: 400 }
      );
    }

    const arrayBuffer = await photoFile.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (!verifyImageMagicBytes(buffer, mimeType)) {
      return NextResponse.json(
        {
          error:
            "Isi file foto tidak valid atau tidak sesuai dengan format JPG, PNG, atau WEBP",
        },
        { status: 400 }
      );
    }

    let photoUrl: string;
    // Di Vercel serverless filesystem bersifat read-only, simpan sebagai Data URL (foto sudah dikompres di client)
    if (process.env.VERCEL === "1") {
      photoUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
    } else {
      try {
        const uploadDir = path.join(process.cwd(), "public", "uploads");
        await fs.mkdir(uploadDir, { recursive: true });

        const uniqueFilename = `${crypto.randomUUID()}${fileExt}`;
        const filePath = path.join(uploadDir, uniqueFilename);
        await fs.writeFile(filePath, buffer);
        photoUrl = `/uploads/${uniqueFilename}`;
      } catch {
        photoUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
      }
    }

    // 5. Hitung serviceType otomatis (WARRANTY jika garansi aktif, HOME_CARE jika habis)
    const warrantyStatus = getWarrantyStatus(unit.bastDate, unit.warrantyDays);
    const serviceType: ServiceType = warrantyStatus.isActive
      ? ServiceType.WARRANTY
      : ServiceType.HOME_CARE;

    // 6. Buat Laporan Kerusakan
    const newReport = await prisma.damageReport.create({
      data: {
        unitId: unit.id,
        category,
        customCategory,
        subIssues,
        description,
        photoUrl,
        reporterWa,
        serviceType,
        status: ReportStatus.PENDING,
      },
      include: {
        unit: true,
      },
    });

    // 6b. Kirim Web Push Notification ke staff (DEVELOPER/TEKNISI) secara aman
    try {
      await notifyStaffNewReport({
        id: newReport.id,
        category: newReport.category,
        customCategory: newReport.customCategory,
        subIssues: newReport.subIssues,
        unit: {
          blockCode: newReport.unit.blockCode,
          cluster: newReport.unit.cluster,
        },
      });
    } catch (err) {
      console.error("[Report Staff Push Notify Error]:", err);
    }

    // 7. Auto-generate saran AI untuk Teknisi & Developer (tanpa kirim spam notifikasi ke penghuni)
    after(async () => {
      try {
        const cooldownSeconds = Number(process.env.AI_COOLDOWN_SECONDS || 60);
        const lastAiRec = await prisma.aiRecommendation.findFirst({
          where: { unitId: unit.id, triggerSource: "AUTO_REPORT" },
          orderBy: { createdAt: "desc" },
          select: { createdAt: true },
        });
        const elapsedSeconds = lastAiRec
          ? (Date.now() - lastAiRec.createdAt.getTime()) / 1000
          : Infinity;

        if (elapsedSeconds >= cooldownSeconds) {
          await generateUnitAiInsight(unit.id, "AUTO_REPORT");
        }
      } catch (err) {
        console.error("[Report Auto AI Insight Error]:", err);
      }
    });

    return NextResponse.json(newReport, { status: 201 });
  } catch (error) {
    console.error("[API POST Reports Error]:", error);
    return NextResponse.json(
      { error: "Gagal membuat laporan kerusakan" },
      { status: 500 }
    );
  }
}
