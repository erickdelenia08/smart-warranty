import crypto from "crypto";
import prisma from "./prisma";
import { getWarrantyStatus } from "./constants";

export const MAX_DEVICES_PER_UNIT = 4;
export const DEVICE_TOKEN_COOKIE = "sw_device_token";
export const LAST_UNIT_COOKIE = "sw_last_unit_token";
export const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 tahun

/**
 * Memeriksa masa garansi unit. Jika garansi sudah berakhir (isActive === false),
 * otomatis mencabut akses & menghapus seluruh data kontak penghuni dari database:
 * 1) Seluruh UnitDeviceAccess (token perangkat, email perangkat, push subscription)
 * 2) Unit.notificationEmail -> null
 * 3) DamageReport.reporterWa (no telepon/WA penghuni) -> null
 */
export async function enforceWarrantyAccess(unit: {
  id: string;
  bastDate: Date | string;
  warrantyDays: number;
}): Promise<{
  expired: boolean;
  expiredAt: Date;
  purgedDevices: number;
  clearedEmails: number;
  clearedPhones: number;
}> {
  const warranty = getWarrantyStatus(unit.bastDate, unit.warrantyDays);
  if (warranty.isActive) {
    return {
      expired: false,
      expiredAt: warranty.expiredAt,
      purgedDevices: 0,
      clearedEmails: 0,
      clearedPhones: 0,
    };
  }

  const [deletedDevices, clearedUnitEmail, clearedReportPhones] =
    await prisma.$transaction([
      prisma.unitDeviceAccess.deleteMany({
        where: { unitId: unit.id },
      }),
      prisma.unit.updateMany({
        where: { id: unit.id, notificationEmail: { not: null } },
        data: { notificationEmail: null },
      }),
      prisma.damageReport.updateMany({
        where: { unitId: unit.id, reporterWa: { not: null } },
        data: { reporterWa: null },
      }),
    ]);

  return {
    expired: true,
    expiredAt: warranty.expiredAt,
    purgedDevices: deletedDevices.count,
    clearedEmails: clearedUnitEmail.count,
    clearedPhones: clearedReportPhones.count,
  };
}

/**
 * Membersihkan otomatis seluruh akses perangkat & data kontak (email + no telepon)
 * pada unit-unit yang masa garansinya sudah berakhir.
 */
export async function purgeExpiredUnitsDeviceAccess(
  units: Array<{ id: string; bastDate: Date | string; warrantyDays: number }>
): Promise<number> {
  const expiredUnitIds = units
    .filter((u) => !getWarrantyStatus(u.bastDate, u.warrantyDays).isActive)
    .map((u) => u.id);

  if (expiredUnitIds.length === 0) return 0;

  const [deletedDevices, clearedUnitEmails, clearedReportPhones] =
    await prisma.$transaction([
      prisma.unitDeviceAccess.deleteMany({
        where: { unitId: { in: expiredUnitIds } },
      }),
      prisma.unit.updateMany({
        where: {
          id: { in: expiredUnitIds },
          notificationEmail: { not: null },
        },
        data: { notificationEmail: null },
      }),
      prisma.damageReport.updateMany({
        where: {
          unitId: { in: expiredUnitIds },
          reporterWa: { not: null },
        },
        data: { reporterWa: null },
      }),
    ]);

  return (
    deletedDevices.count +
    clearedUnitEmails.count +
    clearedReportPhones.count
  );
}

export function generateDeviceToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

export interface BoundUnitInfo {
  id: string;
  blockCode: string;
  cluster: string;
  qrToken: string;
}

export interface DeviceAccessCheckResult {
  allowed: boolean;
  isRegistered: boolean;
  boundToOtherUnit: BoundUnitInfo | null;
  device: {
    id: string;
    deviceToken: string;
    label: string | null;
    email: string | null;
    hasPush: boolean;
    lastSeenAt: Date;
    createdAt: Date;
  } | null;
  activeCount: number;
  maxDevices: number;
}

/**
 * Memeriksa apakah perangkat (berdasarkan cookie deviceToken):
 * - sudah terdaftar di unit ini -> diizinkan
 * - terdaftar di unit LAIN -> ditolak (boundToOtherUnit) agar user hanya bisa akses rumahnya sendiri
 * - belum terdaftar di mana pun -> diizinkan jika slot unit < 4
 */
export async function checkUnitDeviceAccess(
  unitId: string,
  deviceToken?: string | null
): Promise<DeviceAccessCheckResult> {
  const [tokenRecord, activeCount] = await Promise.all([
    deviceToken
      ? prisma.unitDeviceAccess.findUnique({
          where: { deviceToken },
          include: {
            unit: {
              select: {
                id: true,
                blockCode: true,
                cluster: true,
                qrToken: true,
              },
            },
          },
        })
      : Promise.resolve(null),
    prisma.unitDeviceAccess.count({
      where: { unitId },
    }),
  ]);

  if (tokenRecord) {
    if (tokenRecord.unitId !== unitId) {
      return {
        allowed: false,
        isRegistered: false,
        boundToOtherUnit: tokenRecord.unit,
        device: null,
        activeCount,
        maxDevices: MAX_DEVICES_PER_UNIT,
      };
    }

    return {
      allowed: true,
      isRegistered: true,
      boundToOtherUnit: null,
      device: {
        id: tokenRecord.id,
        deviceToken: tokenRecord.deviceToken,
        label: tokenRecord.label,
        email: tokenRecord.email,
        hasPush: Boolean(
          tokenRecord.pushEndpoint &&
            tokenRecord.pushP256dh &&
            tokenRecord.pushAuth
        ),
        lastSeenAt: tokenRecord.lastSeenAt,
        createdAt: tokenRecord.createdAt,
      },
      activeCount,
      maxDevices: MAX_DEVICES_PER_UNIT,
    };
  }

  return {
    allowed: activeCount < MAX_DEVICES_PER_UNIT,
    isRegistered: false,
    boundToOtherUnit: null,
    device: null,
    activeCount,
    maxDevices: MAX_DEVICES_PER_UNIT,
  };
}

/**
 * Mendaftarkan perangkat baru ke unit (jika slot < 4 dan belum terikat ke unit lain)
 * atau memverifikasi perangkat yang sudah terdaftar pada unit ini.
 */
export async function registerOrVerifyUnitDevice(
  unitId: string,
  incomingToken?: string | null,
  label?: string | null
): Promise<DeviceAccessCheckResult> {
  if (incomingToken) {
    const existing = await prisma.unitDeviceAccess.findUnique({
      where: { deviceToken: incomingToken },
      include: {
        unit: {
          select: {
            id: true,
            blockCode: true,
            cluster: true,
            qrToken: true,
          },
        },
      },
    });

    if (existing) {
      if (existing.unitId !== unitId) {
        const activeCount = await prisma.unitDeviceAccess.count({
          where: { unitId },
        });
        return {
          allowed: false,
          isRegistered: false,
          boundToOtherUnit: existing.unit,
          device: null,
          activeCount,
          maxDevices: MAX_DEVICES_PER_UNIT,
        };
      }

      const updated = await prisma.unitDeviceAccess.update({
        where: { id: existing.id },
        data: {
          lastSeenAt: new Date(),
          ...(!existing.label && label ? { label: label.slice(0, 80) } : {}),
        },
      });
      const activeCount = await prisma.unitDeviceAccess.count({
        where: { unitId },
      });

      return {
        allowed: true,
        isRegistered: true,
        boundToOtherUnit: null,
        device: {
          id: updated.id,
          deviceToken: updated.deviceToken,
          label: updated.label,
          email: updated.email,
          hasPush: Boolean(
            updated.pushEndpoint && updated.pushP256dh && updated.pushAuth
          ),
          lastSeenAt: updated.lastSeenAt,
          createdAt: updated.createdAt,
        },
        activeCount,
        maxDevices: MAX_DEVICES_PER_UNIT,
      };
    }
  }

  const activeCount = await prisma.unitDeviceAccess.count({
    where: { unitId },
  });

  if (activeCount >= MAX_DEVICES_PER_UNIT) {
    return {
      allowed: false,
      isRegistered: false,
      boundToOtherUnit: null,
      device: null,
      activeCount,
      maxDevices: MAX_DEVICES_PER_UNIT,
    };
  }

  const newToken = generateDeviceToken();
  const created = await prisma.unitDeviceAccess.create({
    data: {
      unitId,
      deviceToken: newToken,
      label: label ? label.slice(0, 80) : `Perangkat ${activeCount + 1}`,
      lastSeenAt: new Date(),
    },
  });

  return {
    allowed: true,
    isRegistered: true,
    boundToOtherUnit: null,
    device: {
      id: created.id,
      deviceToken: created.deviceToken,
      label: created.label,
      email: created.email,
      hasPush: false,
      lastSeenAt: created.lastSeenAt,
      createdAt: created.createdAt,
    },
    activeCount: activeCount + 1,
    maxDevices: MAX_DEVICES_PER_UNIT,
  };
}
