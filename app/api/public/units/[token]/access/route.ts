import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import {
  COOKIE_MAX_AGE_SECONDS,
  DEVICE_TOKEN_COOKIE,
  LAST_UNIT_COOKIE,
  MAX_DEVICES_PER_UNIT,
  enforceWarrantyAccess,
  registerOrVerifyUnitDevice,
} from "@/lib/unit-access";

/**
 * POST /api/public/units/[token]/access
 * Mendaftarkan / memverifikasi perangkat penghuni pada unit (maksimal 4 perangkat/unit).
 * Sekaligus menyimpan cookie jangka panjang agar alamat QR tidak hilang setelah sekali scan.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    if (!token) {
      return NextResponse.json(
        { error: "Token QR wajib disertakan" },
        { status: 400 }
      );
    }

    const unit = await prisma.unit.findUnique({
      where: { qrToken: token },
      select: {
        id: true,
        blockCode: true,
        qrToken: true,
        bastDate: true,
        warrantyDays: true,
      },
    });

    if (!unit) {
      return NextResponse.json(
        { error: "Unit rumah tidak ditemukan" },
        { status: 404 }
      );
    }

    // Staff (Developer / Teknisi) yang login tidak memakan kuota 4 perangkat penghuni
    const session = await auth();
    if (
      session?.user?.role === "DEVELOPER" ||
      session?.user?.role === "TEKNISI"
    ) {
      const warrantyGate = await enforceWarrantyAccess(unit);
      const activeCount = warrantyGate.expired
        ? 0
        : await prisma.unitDeviceAccess.count({
            where: { unitId: unit.id },
          });
      return NextResponse.json({
        allowed: true,
        isStaff: true,
        device: null,
        activeCount,
        maxDevices: MAX_DEVICES_PER_UNIT,
      });
    }

    // Jika masa garansi habis, otomatis hapus seluruh akses perangkat penghuni & tolak registrasi baru
    const warrantyGate = await enforceWarrantyAccess(unit);
    if (warrantyGate.expired) {
      const response = NextResponse.json(
        {
          allowed: false,
          warrantyExpired: true,
          expiredAt: warrantyGate.expiredAt.toISOString(),
          boundToOtherUnit: null,
          error: `Masa garansi Blok ${unit.blockCode} telah berakhir. Akses portal penghuni otomatis ditutup.`,
          activeCount: 0,
          maxDevices: MAX_DEVICES_PER_UNIT,
        },
        { status: 403 }
      );
      response.cookies.delete(DEVICE_TOKEN_COOKIE);
      response.cookies.delete(LAST_UNIT_COOKIE);
      return response;
    }

    const cookieStore = await cookies();
    const cookieToken = cookieStore.get(DEVICE_TOKEN_COOKIE)?.value;

    let bodyToken: string | undefined;
    let label: string | undefined;
    try {
      const body = await request.json();
      if (typeof body?.deviceToken === "string" && body.deviceToken.trim()) {
        bodyToken = body.deviceToken.trim();
      }
      if (typeof body?.label === "string" && body.label.trim()) {
        label = body.label.trim();
      }
    } catch {
      // Body kosong diperbolehkan
    }

    const result = await registerOrVerifyUnitDevice(
      unit.id,
      cookieToken || bodyToken || null,
      label || null
    );

    if (!result.allowed || !result.device) {
      if (result.boundToOtherUnit) {
        return NextResponse.json(
          {
            allowed: false,
            boundToOtherUnit: result.boundToOtherUnit,
            error: `Perangkat ini terhubung ke Blok ${result.boundToOtherUnit.blockCode}. Anda hanya dapat mengakses halaman rumah Anda sendiri.`,
            activeCount: result.activeCount,
            maxDevices: result.maxDevices,
          },
          { status: 403 }
        );
      }
      return NextResponse.json(
        {
          allowed: false,
          boundToOtherUnit: null,
          error: `Batas maksimal ${MAX_DEVICES_PER_UNIT} orang/perangkat untuk unit Blok ${unit.blockCode} sudah penuh.`,
          activeCount: result.activeCount,
          maxDevices: result.maxDevices,
        },
        { status: 403 }
      );
    }

    const response = NextResponse.json({
      allowed: true,
      isStaff: false,
      device: result.device,
      activeCount: result.activeCount,
      maxDevices: result.maxDevices,
    });

    const isProd = process.env.NODE_ENV === "production";

    response.cookies.set(DEVICE_TOKEN_COOKIE, result.device.deviceToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
      path: "/",
      maxAge: COOKIE_MAX_AGE_SECONDS,
    });

    response.cookies.set(LAST_UNIT_COOKIE, unit.qrToken, {
      httpOnly: false,
      sameSite: "lax",
      secure: isProd,
      path: "/",
      maxAge: COOKIE_MAX_AGE_SECONDS,
    });

    return response;
  } catch (error) {
    console.error("[API Unit Access POST Error]:", error);
    return NextResponse.json(
      { error: "Gagal memverifikasi akses perangkat" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/public/units/[token]/access
 * Penghuni melepas perangkatnya sendiri agar slot kosong kembali dan alamat tersimpan dihapus.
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
      await prisma.unitDeviceAccess.deleteMany({
        where: { unitId: unit.id, deviceToken },
      });
    }

    const response = NextResponse.json({ success: true });
    response.cookies.delete(DEVICE_TOKEN_COOKIE);
    response.cookies.delete(LAST_UNIT_COOKIE);
    return response;
  } catch (error) {
    console.error("[API Unit Access DELETE Error]:", error);
    return NextResponse.json(
      { error: "Gagal melepas perangkat" },
      { status: 500 }
    );
  }
}
