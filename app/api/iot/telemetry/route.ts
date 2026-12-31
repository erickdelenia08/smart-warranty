import { after, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { iotTelemetrySchema } from "@/lib/validations";
import { evaluateSensorAlert, isAlertEscalation } from "@/lib/constants";
import { generateUnitAiInsight } from "@/lib/ai";
import {
  notifyStaffDangerAlert,
  notifyUnitAnomalyAndRecommendation,
} from "@/lib/notifications";
import { STAFF_DANGER_COOLDOWN_MS } from "@/lib/staff-alert";
import { AlertLevel } from "@/generated/prisma/enums";

// Memberi waktu cukup bagi pekerjaan after() (analisis AI, push, email)
export const maxDuration = 60;

/**
 * POST /api/iot/telemetry
 * Autentikasi ESP32 via header `x-device-key`.
 * Merekam SensorLog, memperbarui status alat, dan memicu Lapis 2 AI Hybrid jika terjadi eskalasi anomali.
 */
export async function POST(request: Request) {
  try {
    const deviceKey = request.headers.get("x-device-key");

    if (!deviceKey) {
      return NextResponse.json(
        { error: "Header 'x-device-key' wajib disertakan" },
        { status: 401 }
      );
    }

    // 1. Cari perangkat IoT berdasarkan deviceKey
    const device = await prisma.iotDevice.findUnique({
      where: { deviceKey },
      include: { unit: true },
    });

    if (!device) {
      return NextResponse.json(
        { error: "Perangkat IoT tidak terdaftar atau kunci akses salah" },
        { status: 401 }
      );
    }

    if (!device.unitId) {
      return NextResponse.json(
        { error: "Perangkat IoT berstatus standby dan belum dipasangkan ke unit manapun" },
        { status: 400 }
      );
    }

    if (!device.isActive) {
      return NextResponse.json(
        { error: "Perangkat IoT dinonaktifkan" },
        { status: 400 }
      );
    }

    // 2. Validasi payload telemetri
    const body = await request.json();
    const validation = iotTelemetrySchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error:
            validation.error.issues[0]?.message ||
            "Format data telemetri tidak valid",
        },
        { status: 400 }
      );
    }

    const { temperature, humidity, lightLux, gasLevel } = validation.data;

    // 3. Evaluasi Alert Level Lapis 1 (Rule-Based)
    const alertLevel = evaluateSensorAlert({
      temperature,
      humidity,
      lightLux,
      gasLevel,
    });

    const now = new Date();
    const unitId = device.unitId;

    // 4. Cek log sensor sebelumnya untuk unit ini guna mendeteksi eskalasi
    const previousLog = await prisma.sensorLog.findFirst({
      where: { unitId },
      orderBy: { createdAt: "desc" },
    });

    // Cooldown peringatan staf dicek lewat database (aman di serverless):
    // lewati jika unit ini sudah punya log DANGER dalam 5 menit terakhir.
    const recentDangerLog =
      alertLevel === AlertLevel.DANGER
        ? await prisma.sensorLog.findFirst({
            where: {
              unitId,
              alertLevel: AlertLevel.DANGER,
              createdAt: { gte: new Date(now.getTime() - STAFF_DANGER_COOLDOWN_MS) },
            },
            select: { id: true },
          })
        : null;

    // 5. Simpan log sensor baru & update lastSeenAt perangkat
    const [sensorLog] = await prisma.$transaction([
      prisma.sensorLog.create({
        data: {
          deviceId: device.id,
          unitId,
          temperature,
          humidity,
          lightLux,
          gasLevel,
          alertLevel,
          createdAt: now,
        },
      }),
      prisma.iotDevice.update({
        where: { id: device.id },
        data: { lastSeenAt: now },
      }),
    ]);

    // Peringatan ke staf dikirim tanpa menunggu analisis AI
    if (alertLevel === AlertLevel.DANGER && !recentDangerLog && device.unit) {
      const { blockCode, cluster } = device.unit;
      after(async () => {
        try {
          await notifyStaffDangerAlert({ unitId, blockCode, cluster, gasLevel });
        } catch (err) {
          console.error("[IoT Staff Danger Notify Error]:", err);
        }
      });
    }

    // 6. Logika Lapis 2 (AI Hybrid Anomaly Escalation)
    // Picu analisis otomatis jika tingkat bahaya naik (termasuk WARNING → DANGER)
    if (isAlertEscalation(previousLog?.alertLevel, alertLevel)) {
      const cooldownSeconds = Number(process.env.AI_COOLDOWN_SECONDS || 60);

      // Cek AiRecommendation terakhir untuk unit ini
      const lastAiRec = await prisma.aiRecommendation.findFirst({
        where: { unitId },
        orderBy: { createdAt: "desc" },
      });

      const elapsedSeconds = lastAiRec
        ? (now.getTime() - lastAiRec.createdAt.getTime()) / 1000
        : Infinity;

      if (elapsedSeconds >= cooldownSeconds) {
        // after(): respons langsung dikirim, tetapi platform tetap menunggu tugas ini selesai
        after(async () => {
          try {
            const aiRec = await generateUnitAiInsight(unitId, "AUTO_ANOMALY");
            await notifyUnitAnomalyAndRecommendation(
              unitId,
              { temperature, humidity, lightLux, gasLevel, alertLevel },
              aiRec
            );
          } catch (err) {
            console.error("[IoT Background AI/Notify Trigger Error]:", err);
          }
        });
      } else if (alertLevel === AlertLevel.DANGER && lastAiRec) {
        // Tetap kirim notifikasi bahaya meski analisis AI sedang cooldown
        after(async () => {
          try {
            await notifyUnitAnomalyAndRecommendation(
              unitId,
              { temperature, humidity, lightLux, gasLevel, alertLevel },
              lastAiRec
            );
          } catch (err) {
            console.error("[IoT Danger Notify Error]:", err);
          }
        });
      }
    }

    return NextResponse.json({
      success: true,
      logId: sensorLog.id,
      alertLevel,
      receivedAt: now,
    });
  } catch (error) {
    console.error("[API IoT Telemetry Error]:", error);
    return NextResponse.json(
      { error: "Gagal memproses data telemetri sensor" },
      { status: 500 }
    );
  }
}
