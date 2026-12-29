import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { DEVICE_TOKEN_COOKIE } from "@/lib/unit-access";
import { sendRecommendationEmail } from "@/lib/notifications";

const preferencesSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Format alamat email tidak valid")
    .or(z.literal(""))
    .optional(),
  label: z.string().trim().max(80, "Nama perangkat maksimal 80 karakter").optional(),
});

/**
 * PATCH /api/public/units/[token]/preferences
 * Menyimpan atau memperbarui email penerima rekomendasi & label perangkat penghuni.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const unit = await prisma.unit.findUnique({
      where: { qrToken: token },
      select: { id: true },
    });

    if (!unit) {
      return NextResponse.json(
        { error: "Unit tidak ditemukan" },
        { status: 404 }
      );
    }

    const cookieStore = await cookies();
    const deviceToken = cookieStore.get(DEVICE_TOKEN_COOKIE)?.value;

    if (!deviceToken) {
      return NextResponse.json(
        { error: "Perangkat belum terdaftar pada unit ini. Muat ulang halaman." },
        { status: 401 }
      );
    }

    const existing = await prisma.unitDeviceAccess.findFirst({
      where: { unitId: unit.id, deviceToken },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Akses perangkat tidak ditemukan pada unit ini" },
        { status: 403 }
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

    const nextEmail =
      parsed.data.email !== undefined
        ? parsed.data.email === ""
          ? null
          : parsed.data.email.toLowerCase()
        : existing.email;

    const nextLabel =
      parsed.data.label !== undefined
        ? parsed.data.label || existing.label
        : existing.label;

    const updated = await prisma.unitDeviceAccess.update({
      where: { id: existing.id },
      data: {
        email: nextEmail,
        label: nextLabel,
        lastSeenAt: new Date(),
      },
    });

    return NextResponse.json({
      success: true,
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
 * Mengirim contoh email rekomendasi terbaru ke email perangkat penghuni (uji coba).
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

    const cookieStore = await cookies();
    const deviceToken = cookieStore.get(DEVICE_TOKEN_COOKIE)?.value;
    if (!deviceToken) {
      return NextResponse.json({ error: "Perangkat belum terdaftar" }, { status: 401 });
    }

    const device = await prisma.unitDeviceAccess.findFirst({
      where: { unitId: unit.id, deviceToken },
    });

    if (!device?.email) {
      return NextResponse.json(
        { error: "Simpan alamat email terlebih dahulu sebelum mengirim uji coba" },
        { status: 400 }
      );
    }

    const latestLog = unit.sensorLogs[0];
    const latestAi = unit.aiInsights[0];

    const result = await sendRecommendationEmail([device.email], {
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

    return NextResponse.json({
      success: true,
      simulated: Boolean(result.simulated),
      message: result.simulated
        ? "Email uji coba dicatat di log server (SMTP_USER & SMTP_PASS belum diisi di .env)."
        : `Email rekomendasi berhasil dikirim ke ${device.email}.`,
    });
  } catch (error) {
    console.error("[API Preferences POST Test Email Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengirim email uji coba" },
      { status: 500 }
    );
  }
}
