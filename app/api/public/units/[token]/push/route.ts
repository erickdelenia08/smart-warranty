import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import prisma from "@/lib/prisma";
import {
  DEVICE_TOKEN_COOKIE,
  LAST_UNIT_COOKIE,
  enforceWarrantyAccess,
} from "@/lib/unit-access";
import {
  formatAnomalyPushBody,
  sendSingleDeviceTestPush,
} from "@/lib/notifications";

const pushSubscriptionSchema = z.object({
  endpoint: z.string().url("Endpoint Web Push tidak valid"),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

/**
 * POST /api/public/units/[token]/push
 * Menyimpan Web Push subscription untuk perangkat penghuni ini.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const unit = await prisma.unit.findUnique({
      where: { qrToken: token },
      select: { id: true, bastDate: true, warrantyDays: true },
    });

    if (!unit) {
      return NextResponse.json({ error: "Unit tidak ditemukan" }, { status: 404 });
    }

    const warrantyGate = await enforceWarrantyAccess(unit);
    if (warrantyGate.expired) {
      const response = NextResponse.json(
        {
          error:
            "Masa garansi unit telah berakhir. Notifikasi penghuni telah dinonaktifkan otomatis.",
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
    if (!deviceToken) {
      return NextResponse.json({ error: "Perangkat belum terdaftar" }, { status: 401 });
    }

    const existing = await prisma.unitDeviceAccess.findFirst({
      where: { unitId: unit.id, deviceToken },
    });

    if (!existing) {
      return NextResponse.json({ error: "Akses perangkat tidak valid" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = pushSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Subscription push tidak valid" },
        { status: 400 }
      );
    }

    await prisma.unitDeviceAccess.update({
      where: { id: existing.id },
      data: {
        pushEndpoint: parsed.data.endpoint,
        pushP256dh: parsed.data.keys.p256dh,
        pushAuth: parsed.data.keys.auth,
        lastSeenAt: new Date(),
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[API Push Subscribe Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengaktifkan notifikasi HP" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/public/units/[token]/push
 * Menonaktifkan Web Push subscription perangkat penghuni ini.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const unit = await prisma.unit.findUnique({
      where: { qrToken: token },
      select: { id: true },
    });

    const cookieStore = await cookies();
    const deviceToken = cookieStore.get(DEVICE_TOKEN_COOKIE)?.value;

    if (unit && deviceToken) {
      await prisma.unitDeviceAccess.updateMany({
        where: { unitId: unit.id, deviceToken },
        data: {
          pushEndpoint: null,
          pushP256dh: null,
          pushAuth: null,
        },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[API Push Unsubscribe Error]:", error);
    return NextResponse.json(
      { error: "Gagal menonaktifkan notifikasi HP" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/public/units/[token]/push
 * Mengirim notifikasi uji coba singkat ke HP perangkat ini.
 */
export async function PUT(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const unit = await prisma.unit.findUnique({
      where: { qrToken: token },
      include: {
        sensorLogs: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });

    if (!unit) {
      return NextResponse.json({ error: "Unit tidak ditemukan" }, { status: 404 });
    }

    const warrantyGate = await enforceWarrantyAccess(unit);
    if (warrantyGate.expired) {
      const response = NextResponse.json(
        {
          error:
            "Masa garansi unit telah berakhir. Akses notifikasi penghuni telah ditutup otomatis.",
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
    if (!deviceToken) {
      return NextResponse.json({ error: "Perangkat belum terdaftar" }, { status: 401 });
    }

    const device = await prisma.unitDeviceAccess.findFirst({
      where: { unitId: unit.id, deviceToken },
    });

    if (!device) {
      return NextResponse.json({ error: "Perangkat tidak ditemukan" }, { status: 403 });
    }

    const latestLog = unit.sensorLogs[0] || {
      temperature: 33.2,
      humidity: 78,
      gasLevel: 240,
    };

    const result = await sendSingleDeviceTestPush(device.id, {
      title: `Anomali Sensor • Blok ${unit.blockCode}`,
      body: formatAnomalyPushBody(latestLog),
      url: `/u/${unit.qrToken}?tab=iot`,
      tag: `test-push-${unit.id}`,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.error || "Gagal mengirim notifikasi uji coba",
          needsResubscribe: Boolean(result.needsResubscribe),
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { success: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[API Push Test Error]:", error);
    return NextResponse.json(
      { error: "Gagal mengirim notifikasi uji coba" },
      { status: 500 }
    );
  }
}
