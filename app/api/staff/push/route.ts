import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import {
  isSafeWebPushEndpoint,
  staffPushSubscribeSchema,
} from "@/lib/validations";
import { NO_STORE_HEADERS, safeParseJsonBody } from "@/lib/units";

async function requireStaffSession() {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      errorResponse: NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const role = session.user.role;
  if (role !== "DEVELOPER" && role !== "TEKNISI") {
    return {
      errorResponse: NextResponse.json(
        { error: "Akses ditolak: hanya staff yang dapat mengatur notifikasi" },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  return { userId: session.user.id };
}

/**
 * GET /api/staff/push
 * Cek status langganan Web Push user staff yang sedang login.
 * Mendukung query opsional ?endpoint=... untuk memeriksa perangkat saat ini.
 */
export async function GET(request: Request) {
  try {
    const authResult = await requireStaffSession();
    if ("errorResponse" in authResult) {
      return authResult.errorResponse;
    }

    const { searchParams } = new URL(request.url);
    const endpoint = searchParams.get("endpoint")?.trim();

    const subscriptions = await prisma.staffPushSubscription.findMany({
      where: { userId: authResult.userId },
      select: { id: true, endpoint: true },
    });

    const subscribed = endpoint
      ? subscriptions.some((s) => s.endpoint === endpoint)
      : subscriptions.length > 0;

    return NextResponse.json(
      { subscribed, count: subscriptions.length },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("[API GET Staff Push Error]:", error);
    return NextResponse.json(
      { error: "Gagal memeriksa status notifikasi staff" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * POST /api/staff/push
 * Menyimpan atau memperbarui (upsert by endpoint) langganan Web Push staff.
 */
export async function POST(request: Request) {
  try {
    const authResult = await requireStaffSession();
    if ("errorResponse" in authResult) {
      return authResult.errorResponse;
    }

    const parsedBody = await safeParseJsonBody(request);
    if (!parsedBody.ok) {
      return NextResponse.json(
        { error: "Format JSON langganan notifikasi tidak valid" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const validation = staffPushSubscribeSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      return NextResponse.json(
        {
          error:
            validation.error.issues[0]?.message ||
            "Data langganan notifikasi tidak valid",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { endpoint, keys, label } = validation.data;

    await prisma.staffPushSubscription.upsert({
      where: { endpoint },
      create: {
        userId: authResult.userId,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        label: label ?? null,
      },
      update: {
        userId: authResult.userId,
        p256dh: keys.p256dh,
        auth: keys.auth,
        label: label ?? null,
      },
    });

    const count = await prisma.staffPushSubscription.count({
      where: { userId: authResult.userId },
    });

    return NextResponse.json(
      { success: true, subscribed: true, count },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("[API POST Staff Push Error]:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan langganan notifikasi" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * DELETE /api/staff/push
 * Menghapus langganan Web Push user staff (spesifik endpoint bila diberikan, atau seluruh perangkat user).
 */
export async function DELETE(request: Request) {
  try {
    const authResult = await requireStaffSession();
    if ("errorResponse" in authResult) {
      return authResult.errorResponse;
    }

    const { searchParams } = new URL(request.url);
    let endpoint = searchParams.get("endpoint")?.trim() || undefined;

    if (!endpoint) {
      const parsedBody = await safeParseJsonBody(request, { allowEmpty: true });
      if (
        parsedBody.ok &&
        parsedBody.data &&
        typeof parsedBody.data === "object" &&
        "endpoint" in parsedBody.data &&
        typeof (parsedBody.data as { endpoint?: unknown }).endpoint === "string"
      ) {
        const trimmed = (parsedBody.data as { endpoint: string }).endpoint.trim();
        if (trimmed.length > 0) {
          endpoint = trimmed;
        }
      }
    }

    if (endpoint && !isSafeWebPushEndpoint(endpoint)) {
      return NextResponse.json(
        { error: "Endpoint notifikasi harus menggunakan HTTPS publik yang aman" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await prisma.staffPushSubscription.deleteMany({
      where: {
        userId: authResult.userId,
        ...(endpoint ? { endpoint } : {}),
      },
    });

    const count = await prisma.staffPushSubscription.count({
      where: { userId: authResult.userId },
    });

    return NextResponse.json(
      { success: true, subscribed: false, count },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("[API DELETE Staff Push Error]:", error);
    return NextResponse.json(
      { error: "Gagal menonaktifkan langganan notifikasi" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
