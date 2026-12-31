import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import {
  DEVICE_TOKEN_COOKIE,
  LAST_UNIT_COOKIE,
  enforceWarrantyAccess,
} from "@/lib/unit-access";
import { sendRecommendationEmail } from "@/lib/notifications";

const preferencesSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Format alamat email tidak valid")
    .or(z.literal(""))
    .optional(),
  label: z
    .string()
    .trim()
    .max(80, "Nama perangkat maksimal 80 karakter")
    .optional(),
});

/**
 * PATCH /api/public/units/[token]/preferences
 * Menyimpan atau memperbarui email penerima rekomendasi & label perangkat penghuni.
 * Juga mendukung mode preview Staff (Developer/Teknisi) dengan menyimpan ke Unit.notificationEmail.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const unit = await prisma.unit.findUnique({
      where: { qrToken: token },
      select: {
        id: true,
        notificationEmail: true,
        bastDate: true,
        warrantyDays: true,
      },
    });

    if (!unit) {
      return NextResponse.json(
        { error: "Unit tidak ditemukan" },
        { status: 404 }
      );
    }

    const body = await request.json();
    const parsed = preferencesSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data tidak valid" },
        { status: 400 }
      );
    }

    const session = await auth();
    const isStaff =
      session?.user?.role === "DEVELOPER" || session?.user?.role === "TEKNISI";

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

    const cookieStore = await cookies();
    const deviceToken = cookieStore.get(DEVICE_TOKEN_COOKIE)?.value;

    const existingDevice = deviceToken
      ? await prisma.unitDeviceAccess.findFirst({
          where: { unitId: unit.id, deviceToken },
        })
      : null;

    if (!existingDevice && !isStaff) {
      return NextResponse.json(
        { error: "Perangkat belum terdaftar pada unit ini. Muat ulang halaman." },
        { status: 401 }
      );
    }

    const nextEmail =
      parsed.data.email !== undefined
        ? parsed.data.email === ""
          ? null
          : parsed.data.email.toLowerCase()
        : existingDevice?.email ?? unit.notificationEmail ?? null;

    // Jika Staff tanpa slot perangkat penghuni, simpan langsung ke email notifikasi unit
    if (!existingDevice && isStaff) {
      await prisma.unit.update({
        where: { id: unit.id },
        data: { notificationEmail: nextEmail },
      });

      return NextResponse.json({
        success: true,
        email: nextEmail,
        device: null,
      });
    }

    // Penghuni terdaftar: simpan ke perangkatnya & sinkronkan email utama unit jika masih kosong
    const nextLabel =
      parsed.data.label !== undefined
        ? parsed.data.label || existingDevice!.label
        : existingDevice!.label;

    const updated = await prisma.unitDeviceAccess.update({
      where: { id: existingDevice!.id },
      data: {
        email: nextEmail,
        label: nextLabel,
        lastSeenAt: new Date(),
      },
    });

    if (nextEmail && !unit.notificationEmail) {
      await prisma.unit.update({
        where: { id: unit.id },
        data: { notificationEmail: nextEmail },
      });
    }

    return NextResponse.json({
      success: true,
      email: updated.email,
      device: {
        id: updated.id,
        label: updated.label,
        email: updated.email,
        hasPush: Boolean(
          updated.pushEndpoint && updated.pushP256dh && updated.pushAuth
        ),
      },
    });
  } catch (error) {
    console.error("[API Preferences PATCH Error]:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan preferensi email" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/public/units/[token]/preferences
 * Mengirim contoh email rekomendasi terbaru ke email penghuni / unit (uji coba).
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const unit = await prisma.unit.findUnique({
      where: { qrToken: token },
      include: {
        sensorLogs: { orderBy: { createdAt: "desc" }, take: 1 },
        aiInsights: { orderBy: { createdAt: "desc" }, take: 1 },
      },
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

    const cookieStore = await cookies();
    const deviceToken = cookieStore.get(DEVICE_TOKEN_COOKIE)?.value;
    const device = deviceToken
      ? await prisma.unitDeviceAccess.findFirst({
          where: { unitId: unit.id, deviceToken },
        })
      : null;

    if (!device && !isStaff) {
      return NextResponse.json(
        { error: "Perangkat belum terdaftar" },
        { status: 401 }
      );
    }

    const targetEmail = device?.email || unit.notificationEmail;
    if (!targetEmail) {
      return NextResponse.json(
        { error: "Simpan alamat email terlebih dahulu sebelum mengirim uji coba" },
        { status: 400 }
      );
    }

    const latestLog = unit.sensorLogs[0];
    const latestAi = unit.aiInsights[0];

    const result = await sendRecommendationEmail([targetEmail], {
      blockCode: unit.blockCode,
      cluster: unit.cluster,
      qrToken: unit.qrToken,
      riskScore: latestAi?.riskScore ?? 20,
      residentAdvice:
        latestAi?.residentAdvice ||
        "Ini adalah email uji coba dari Smart Warranty. Anda akan menerima rekomendasi perawatan setiap kali sensor mendeteksi anomali pada rumah Anda.",
      sensorSummary: latestLog
        ? `Suhu ${latestLog.temperature.toFixed(1)}°C, Kelembapan ${latestLog.humidity.toFixed(0)}%, Gas ${latestLog.gasLevel.toFixed(0)} ppm`
        : undefined,
    });

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 502 });
    }

    const providerLabel =
      result.provider === "resend"
        ? "via Resend"
        : result.provider === "brevo"
        ? "via Brevo HTTP API"
        : "via SMTP";

    return NextResponse.json({
      success: true,
      simulated: Boolean(result.simulated),
      provider: result.provider || null,
      message: result.simulated
        ? `Email uji coba ke ${targetEmail} dicatat di log server (RESEND_API_KEY / BREVO_API_KEY / SMTP belum diisi di .env).`
        : `Email rekomendasi berhasil dikirim ke ${targetEmail} (${providerLabel}).`,
    });
  } catch (error) {
    console.error("[API Preferences POST Test Email Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengirim email uji coba" },
      { status: 500 }
    );
  }
}
