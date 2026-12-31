import nodemailer from "nodemailer";
import * as webpush from "web-push";
import prisma from "./prisma";
import { getDamageCategoryLabel, getWarrantyStatus } from "./constants";
import { escapeHtml } from "./html";
import {
  buildStaffDangerPayload,
  type StaffDangerAlertInput,
} from "./staff-alert";
import {
  DamageCategory,
  NotificationType,
  ReportStatus,
} from "@/generated/prisma/enums";

export interface SensorReadingSummary {
  temperature: number;
  humidity: number;
  gasLevel: number;
  lightLux?: number;
  alertLevel?: string;
}

export interface WebPushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

/**
 * Format notifikasi singkat untuk anomali sensor di HP:
 * Menampilkan angka sensor utama + tulisan "1 rekomendasi baru (klik untuk melihat selengkapnya)"
 */
export function formatAnomalyPushBody(sensor?: SensorReadingSummary | null): string {
  if (!sensor) {
    return "1 rekomendasi baru (klik untuk melihat selengkapnya)";
  }
  const temp = sensor.temperature.toFixed(1);
  const hum = sensor.humidity.toFixed(0);
  const gas = sensor.gasLevel.toFixed(0);
  return `Suhu ${temp}°C, Lembap ${hum}%, Gas ${gas} ppm — 1 rekomendasi baru (klik untuk melihat selengkapnya)`;
}

function getAppBaseUrl(): string {
  const explicit =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.AUTH_URL ||
    process.env.NEXTAUTH_URL;
  if (explicit) {
    return explicit.replace(/\/$/, "");
  }
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (vercelHost) {
    return `https://${vercelHost.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
  }
  return "http://localhost:3000";
}

function resolveVapidSubject(): string {
  const raw = process.env.VAPID_SUBJECT?.trim();
  // Apple Push Service (web.push.apple.com) menolak domain .local dengan 400 BadJwtToken
  if (raw && !raw.toLowerCase().endsWith(".local")) {
    return raw;
  }
  const baseUrl = getAppBaseUrl();
  if (baseUrl.startsWith("https://")) {
    return baseUrl;
  }
  return "mailto:admin@smart-warranty.app";
}

function configureVapid(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = resolveVapidSubject();

  if (!publicKey || !privateKey) {
    return false;
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

const WEB_PUSH_OPTIONS: webpush.RequestOptions = {
  TTL: 3600,
  urgency: "high",
};

/**
 * Mengirim Web Push Notification ke semua perangkat yang mengaktifkan notifikasi pada unit.
 */
export async function sendUnitWebPush(
  unitId: string,
  payload: WebPushPayload
): Promise<{ sent: number; failed: number; skipped?: boolean }> {
  if (!configureVapid()) {
    console.warn("[WebPush] VAPID keys belum diatur di .env — pengiriman push dilewati.");
    return { sent: 0, failed: 0, skipped: true };
  }

  const devices = await prisma.unitDeviceAccess.findMany({
    where: {
      unitId,
      pushEndpoint: { not: null },
      pushP256dh: { not: null },
      pushAuth: { not: null },
    },
  });

  if (devices.length === 0) {
    return { sent: 0, failed: 0 };
  }

  const serialized = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url,
    tag: payload.tag || `smart-warranty-${unitId}`,
  });

  let sent = 0;
  let failed = 0;

  await Promise.all(
    devices.map(async (dev) => {
      if (!dev.pushEndpoint || !dev.pushP256dh || !dev.pushAuth) return;
      try {
        await webpush.sendNotification(
          {
            endpoint: dev.pushEndpoint,
            keys: {
              p256dh: dev.pushP256dh,
              auth: dev.pushAuth,
            },
          },
          serialized,
          WEB_PUSH_OPTIONS
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;

        // Bersihkan subscription yang sudah kedaluwarsa/dicabut browser
        if (statusCode === 404 || statusCode === 410) {
          await prisma.unitDeviceAccess
            .update({
              where: { id: dev.id },
              data: {
                pushEndpoint: null,
                pushP256dh: null,
                pushAuth: null,
              },
            })
            .catch(() => {});
        } else {
          console.warn(`[WebPush Error device=${dev.id}]:`, err);
        }
      }
    })
  );

  return { sent, failed };
}

/**
 * Mengirim Web Push test ke satu perangkat spesifik (tombol "Tes Notifikasi").
 */
export async function sendSingleDeviceTestPush(
  deviceId: string,
  payload: WebPushPayload
): Promise<{ ok: boolean; error?: string; needsResubscribe?: boolean }> {
  if (!configureVapid()) {
    return { ok: false, error: "VAPID keys belum dikonfigurasi di server." };
  }

  const dev = await prisma.unitDeviceAccess.findUnique({
    where: { id: deviceId },
  });

  if (!dev || !dev.pushEndpoint || !dev.pushP256dh || !dev.pushAuth) {
    return { ok: false, error: "Perangkat ini belum mengaktifkan notifikasi HP." };
  }

  try {
    await webpush.sendNotification(
      {
        endpoint: dev.pushEndpoint,
        keys: {
          p256dh: dev.pushP256dh,
          auth: dev.pushAuth,
        },
      },
      JSON.stringify(payload),
      WEB_PUSH_OPTIONS
    );
    return { ok: true };
  } catch (err: unknown) {
    const statusCode =
      typeof err === "object" && err !== null && "statusCode" in err
        ? Number((err as { statusCode?: number }).statusCode)
        : 0;
    const body =
      typeof err === "object" && err !== null && "body" in err
        ? String((err as { body?: unknown }).body ?? "").trim()
        : "";
    const rawMsg =
      err instanceof Error ? err.message : "Gagal mengirim push test";

    console.warn(
      `[WebPush Test Error device=${dev.id} status=${statusCode}]: ${rawMsg} ${body}`
    );

    const isStaleSub =
      statusCode === 404 ||
      statusCode === 410 ||
      body.includes("VapidPkHashMismatch") ||
      body.includes("ExpiredSubscription") ||
      body.includes("Unregistered");

    if (isStaleSub) {
      await prisma.unitDeviceAccess
        .update({
          where: { id: dev.id },
          data: {
            pushEndpoint: null,
            pushP256dh: null,
            pushAuth: null,
          },
        })
        .catch(() => {});

      return {
        ok: false,
        needsResubscribe: true,
        error:
          "Langganan notifikasi perangkat ini sudah kedaluwarsa atau tidak cocok dengan kunci VAPID server. Silakan klik 'Aktifkan Notifikasi HP' ulang.",
      };
    }

    if (statusCode === 400 && body.includes("BadJwtToken")) {
      return {
        ok: false,
        error:
          "Konfigurasi VAPID server ditolak Apple Push (BadJwtToken). Pastikan VAPID_SUBJECT di Vercel memakai email/domain valid (bukan .local) dan VAPID keys tanpa spasi/baris baru.",
      };
    }

    const detail = statusCode
      ? `HTTP ${statusCode}${body ? ` (${body.slice(0, 120)})` : ""}`
      : rawMsg;
    return {
      ok: false,
      error: `Gagal mengirim notifikasi ke layanan push: ${detail}`,
    };
  }
}

export interface RecommendationEmailPayload {
  blockCode: string;
  cluster: string;
  qrToken: string;
  riskScore: number;
  residentAdvice: string;
  sensorSummary?: string;
}

/**
 * Mengirim email rekomendasi ke seluruh alamat email penghuni yang terdaftar di unit.
 * Prioritas 1: Resend HTTP API (HTTPS port 443 — paling simpel tanpa form alamat perusahaan).
 * Prioritas 2: Brevo Transactional Email HTTP API (HTTPS port 443 — 300 email/hari ke email mana saja).
 * Prioritas 3: SMTP via Nodemailer (Gmail App Password / SMTP umum).
 * Fallback aman: mencatat preview di log server jika belum ada kredensial email.
 */
export async function sendRecommendationEmail(
  rawRecipients: string[],
  payload: RecommendationEmailPayload
): Promise<{
  sent: number;
  simulated?: boolean;
  provider?: "resend" | "brevo" | "smtp";
  error?: string;
}> {
  const recipients = Array.from(
    new Set(
      rawRecipients
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes("@"))
    )
  );

  if (recipients.length === 0) {
    return { sent: 0 };
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const resendFrom =
    process.env.RESEND_FROM?.trim() ||
    "Smart Warranty <onboarding@resend.dev>";

  const brevoApiKey = process.env.BREVO_API_KEY?.trim();
  const brevoSenderEmail =
    process.env.BREVO_SENDER_EMAIL?.trim() || process.env.SMTP_USER?.trim();
  const brevoSenderName =
    process.env.BREVO_SENDER_NAME?.trim() || "Smart Warranty";

  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const rawSmtpPass = process.env.SMTP_PASS?.trim();
  const smtpPass =
    rawSmtpPass && smtpHost.toLowerCase().includes("gmail.com")
      ? rawSmtpPass.replace(/\s+/g, "")
      : rawSmtpPass;
  const smtpPort = Number(process.env.SMTP_PORT || 465);
  const smtpFrom =
    process.env.SMTP_FROM?.trim() ||
    (smtpUser
      ? `Smart Warranty <${smtpUser}>`
      : "Smart Warranty <no-reply@smart-warranty.local>");

  const healthScore = Math.max(0, 100 - payload.riskScore);
  const portalUrl = `${getAppBaseUrl()}/u/${payload.qrToken}?tab=iot`;
  const subject = `[Smart Warranty] Rekomendasi Kondisi Rumah — Blok ${payload.blockCode}`;

  const textBody = [
    `Halo Penghuni Blok ${payload.blockCode} (${payload.cluster}),`,
    "",
    payload.sensorSummary
      ? `Pembacaan Sensor Terbaru: ${payload.sensorSummary}`
      : "",
    `Skor Kesehatan Rumah: ${healthScore}/100`,
    "",
    "Rekomendasi Perawatan:",
    payload.residentAdvice,
    "",
    `Lihat detail selengkapnya di portal rumah Anda: ${portalUrl}`,
    "",
    "— Smart Warranty Retention Kit System",
  ]
    .filter(Boolean)
    .join("\n");

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #1e293b; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #0f172a; color: #ffffff; padding: 18px 24px;">
        <div style="font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #34d399; font-weight: bold;">Smart Warranty Portal</div>
        <h2 style="margin: 6px 0 0; font-size: 18px;">Rekomendasi Baru — Blok ${escapeHtml(payload.blockCode)}</h2>
      </div>
      <div style="padding: 20px 24px; background: #ffffff;">
        <p style="margin-top: 0; font-size: 14px;">Halo Penghuni <strong>Blok ${escapeHtml(payload.blockCode)}</strong> (${escapeHtml(payload.cluster)}),</p>
        ${
          payload.sensorSummary
            ? `<div style="background: #fef3c7; border: 1px solid #fde68a; color: #92400e; padding: 12px 14px; border-radius: 8px; font-size: 13px; margin-bottom: 14px;"><strong>Kondisi Sensor:</strong> ${escapeHtml(payload.sensorSummary)}</div>`
            : ""
        }
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px 16px; border-radius: 8px; margin-bottom: 16px;">
          <div style="font-size: 12px; color: #64748b; margin-bottom: 6px;">Skor Kesehatan Rumah: <strong style="color: #0f172a;">${healthScore}/100</strong></div>
          <div style="font-size: 14px; line-height: 1.6; color: #334155;">${escapeHtml(payload.residentAdvice)}</div>
        </div>
        <a href="${escapeHtml(portalUrl)}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-size: 13px; font-weight: bold;">Lihat Selengkapnya di Portal Rumah</a>
      </div>
      <div style="background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 12px 24px; font-size: 11px; color: #94a3b8;">
        Smart Warranty Retention Kit System &bull; Notifikasi Otomatis
      </div>
    </div>
  `;

  // Prioritas 1: Brevo HTTP API (HTTPS port 443 — kirim ke email mana saja)
  if (brevoApiKey) {
    if (!brevoSenderEmail) {
      return {
        sent: 0,
        provider: "brevo",
        error:
          "BREVO_SENDER_EMAIL (atau SMTP_USER) wajib diisi sesuai email pengirim terverifikasi di Brevo.",
      };
    }

    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          accept: "application/json",
          "api-key": brevoApiKey,
        },
        body: JSON.stringify({
          sender: { name: brevoSenderName, email: brevoSenderEmail },
          to: recipients.map((email) => ({ email })),
          subject,
          htmlContent: htmlBody,
          textContent: textBody,
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        const errBody = await res.text();
        console.error(`[Brevo Email Error]: ${res.status} ${errBody}`);
        return {
          sent: 0,
          provider: "brevo",
          error: `Brevo API gagal (${res.status}): ${errBody.slice(0, 180)}`,
        };
      }

      return { sent: recipients.length, provider: "brevo" };
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal menghubungi Brevo API";
      console.error("[Brevo Email Exception]:", err);
      return { sent: 0, provider: "brevo", error: msg };
    }
  }

  // Prioritas 2: SMTP (Gmail App Password / SMTP umum — bisa kirim ke semua alamat email penghuni)
  let smtpError: string | undefined;
  if (smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        connectionTimeout: 10000,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: smtpFrom,
        to: recipients.join(", "),
        subject,
        text: textBody,
        html: htmlBody,
      });

      return { sent: recipients.length, provider: "smtp" };
    } catch (err: unknown) {
      smtpError =
        err instanceof Error ? err.message : "Gagal mengirim email via SMTP";
      console.error("[Email Send Error (SMTP)]:", err);
      if (!resendApiKey) {
        return { sent: 0, provider: "smtp", error: smtpError };
      }
    }
  }

  // Prioritas 3 / Fallback: Resend HTTP API (HTTPS port 443)
  if (resendApiKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify({
          from: resendFrom,
          to: recipients,
          subject,
          html: htmlBody,
          text: textBody,
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        const errBody = await res.text();
        console.error(`[Resend Email Error]: ${res.status} ${errBody}`);
        return {
          sent: 0,
          provider: "resend",
          error: smtpError
            ? `SMTP gagal (${smtpError.slice(0, 140)}) & Resend gagal (${res.status}): ${errBody.slice(0, 160)}`
            : `Resend API gagal (${res.status}): ${errBody.slice(0, 220)}`,
        };
      }

      return { sent: recipients.length, provider: "resend" };
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal menghubungi Resend API";
      console.error("[Resend Email Exception]:", err);
      return { sent: 0, provider: "resend", error: msg };
    }
  }

  console.info(
    `[Email Preview — Brevo/SMTP/Resend belum dikonfigurasi] To: ${recipients.join(", ")} | Subject: ${subject}`
  );
  return { sent: 0, simulated: true };
}

/**
 * Orkestrasi notifikasi anomali sensor + rekomendasi baru:
 * 1) Simpan ke UnitNotification (ikon lonceng)
 * 2) Kirim Web Push singkat ke HP penghuni
 * 3) Kirim email rekomendasi ke seluruh email terdaftar di unit
 */
export async function notifyUnitAnomalyAndRecommendation(
  unitId: string,
  sensorLog: SensorReadingSummary | null,
  aiRec: { id?: string; riskScore: number; residentAdvice: string }
) {
  const unit = await prisma.unit.findUnique({
    where: { id: unitId },
    include: {
      deviceAccesses: {
        select: { email: true },
      },
    },
  });

  if (!unit) return;

  // Jika masa garansi habis, otomatis hapus akses perangkat, email, & no telepon penghuni lalu hentikan notifikasi
  if (!getWarrantyStatus(unit.bastDate, unit.warrantyDays).isActive) {
    await prisma
      .$transaction([
        prisma.unitDeviceAccess.deleteMany({ where: { unitId: unit.id } }),
        prisma.unit.updateMany({
          where: { id: unit.id, notificationEmail: { not: null } },
          data: { notificationEmail: null },
        }),
        prisma.damageReport.updateMany({
          where: { unitId: unit.id, reporterWa: { not: null } },
          data: { reporterWa: null },
        }),
      ])
      .catch(() => {});
    return;
  }

  const isAnomaly = Boolean(sensorLog);
  const title = isAnomaly
    ? `Anomali Sensor • Blok ${unit.blockCode}`
    : `Rekomendasi Baru • Blok ${unit.blockCode}`;
  const body = formatAnomalyPushBody(sensorLog);

  // 1. Simpan notifikasi in-app (lonceng)
  await prisma.unitNotification.create({
    data: {
      unitId: unit.id,
      type: isAnomaly
        ? NotificationType.SENSOR_ANOMALY
        : NotificationType.AI_RECOMMENDATION,
      title,
      body,
      metaJson: JSON.stringify({
        riskScore: aiRec.riskScore,
        recommendationId: aiRec.id || null,
        sensor: sensorLog || null,
      }),
    },
  });

  // 2. Kirim Web Push singkat ke HP
  await sendUnitWebPush(unit.id, {
    title,
    body,
    url: `/u/${unit.qrToken}?tab=iot`,
    tag: `unit-anomaly-${unit.id}`,
  });

  // 3. Kirim email rekomendasi ke semua email terdaftar pada unit (unit.notificationEmail + perangkat)
  const emails = [
    ...(unit.notificationEmail ? [unit.notificationEmail] : []),
    ...unit.deviceAccesses
      .map((d) => d.email)
      .filter((e): e is string => Boolean(e && e.trim())),
  ];

  const sensorSummary = sensorLog
    ? `Suhu ${sensorLog.temperature.toFixed(1)}°C, Kelembapan ${sensorLog.humidity.toFixed(0)}%, Gas ${sensorLog.gasLevel.toFixed(0)} ppm`
    : undefined;

  if (emails.length > 0) {
    await sendRecommendationEmail(emails, {
      blockCode: unit.blockCode,
      cluster: unit.cluster,
      qrToken: unit.qrToken,
      riskScore: aiRec.riskScore,
      residentAdvice: aiRec.residentAdvice,
      sensorSummary,
    });
  }
}

const STATUS_LABELS: Record<ReportStatus, string> = {
  PENDING: "Menunggu",
  IN_PROGRESS: "Diproses",
  RESOLVED: "Selesai",
};

/**
 * Orkestrasi notifikasi perubahan status perbaikan laporan:
 * 1) Simpan ke UnitNotification (ikon lonceng)
 * 2) Kirim Web Push ke HP penghuni
 */
export async function notifyUnitReportStatusUpdate(
  unitId: string,
  report: {
    id: string;
    category: DamageCategory;
    customCategory?: string | null;
    status: ReportStatus;
    repairNote: string | null;
  }
) {
  const unit = await prisma.unit.findUnique({
    where: { id: unitId },
    select: {
      id: true,
      blockCode: true,
      qrToken: true,
      bastDate: true,
      warrantyDays: true,
    },
  });

  if (!unit) return;

  // Jika masa garansi habis, otomatis hapus akses perangkat, email, & no telepon penghuni lalu hentikan notifikasi
  if (!getWarrantyStatus(unit.bastDate, unit.warrantyDays).isActive) {
    await prisma
      .$transaction([
        prisma.unitDeviceAccess.deleteMany({ where: { unitId: unit.id } }),
        prisma.unit.updateMany({
          where: { id: unit.id, notificationEmail: { not: null } },
          data: { notificationEmail: null },
        }),
        prisma.damageReport.updateMany({
          where: { unitId: unit.id, reporterWa: { not: null } },
          data: { reporterWa: null },
        }),
      ])
      .catch(() => {});
    return;
  }

  const categoryLabel = getDamageCategoryLabel(
    report.category,
    report.customCategory
  );
  const statusLabel = STATUS_LABELS[report.status] || report.status;
  const shortNote = report.repairNote?.trim()
    ? ` — ${report.repairNote.trim().slice(0, 90)}`
    : "";

  const title = `Update Perbaikan • Blok ${unit.blockCode}`;
  const body = `Laporan ${categoryLabel} kini berstatus: ${statusLabel}${shortNote}`;

  await prisma.unitNotification.create({
    data: {
      unitId: unit.id,
      type: NotificationType.REPORT_UPDATE,
      title,
      body,
      metaJson: JSON.stringify({
        reportId: report.id,
        status: report.status,
        category: report.category,
      }),
    },
  });

  await sendUnitWebPush(unit.id, {
    title,
    body,
    url: `/u/${unit.qrToken}?tab=history`,
    tag: `unit-report-${report.id}-${report.status}`,
  });
}

/**
 * Mengirim Web Push ke seluruh perangkat staff (DEVELOPER/TEKNISI) yang berlangganan.
 * Menggunakan Promise.allSettled dan membersihkan otomatis endpoint 404/410.
 */
async function sendStaffWebPush(
  payload: WebPushPayload
): Promise<{ sent: number; failed: number; skipped?: boolean }> {
  if (!configureVapid()) {
    console.warn(
      "[StaffWebPush] VAPID keys belum diatur di .env — pengiriman push staff dilewati."
    );
    return { sent: 0, failed: 0, skipped: true };
  }

  const subscriptions = await prisma.staffPushSubscription.findMany();
  if (subscriptions.length === 0) {
    return { sent: 0, failed: 0 };
  }

  const serialized = JSON.stringify(payload);
  let sent = 0;
  let failed = 0;

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          serialized,
          WEB_PUSH_OPTIONS
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;

        if (statusCode === 404 || statusCode === 410) {
          await prisma.staffPushSubscription
            .delete({ where: { id: sub.id } })
            .catch(() => {});
        } else {
          console.warn(`[StaffWebPush Error sub=${sub.id}]:`, err);
        }
      }
    })
  );

  return { sent, failed };
}

/** Notifikasi staff saat penghuni mengirim laporan baru. */
export async function notifyStaffNewReport(report: {
  id: string;
  category: DamageCategory;
  customCategory?: string | null;
  subIssues: string;
  unit: {
    blockCode: string;
    cluster: string;
  };
}): Promise<{ sent: number; failed: number; skipped?: boolean }> {
  const categoryLabel = getDamageCategoryLabel(
    report.category,
    report.customCategory
  );

  return sendStaffWebPush({
    title: `Laporan Baru • Blok ${report.unit.blockCode}`,
    body: `Keluhan ${categoryLabel} (${report.unit.cluster}) masuk dan perlu ditangani.`,
    url: "/dashboard/reports?status=PENDING",
    tag: `staff-new-report-${report.id}`,
  });
}

/** Peringatan bahaya sensor (gas) ke staff. Tidak bergantung pada masa garansi. */
export async function notifyStaffDangerAlert(
  input: StaffDangerAlertInput
): Promise<{ sent: number; failed: number; skipped?: boolean }> {
  return sendStaffWebPush(buildStaffDangerPayload(input));
}
