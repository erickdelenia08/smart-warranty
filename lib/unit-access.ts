import crypto from "crypto";
import prisma from "./prisma";

export const MAX_DEVICES_PER_UNIT = 4;
export const DEVICE_TOKEN_COOKIE = "sw_device_token";
export const LAST_UNIT_COOKIE = "sw_last_unit_token";
export const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 tahun

export function generateDeviceToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

export interface DeviceAccessCheckResult {
  allowed: boolean;
  isRegistered: boolean;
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
 * Memeriksa apakah perangkat (berdasarkan cookie deviceToken) sudah terdaftar
 * atau masih ada slot tersedia (< 4 perangkat) pada unit rumah tersebut.
 */
export async function checkUnitDeviceAccess(
  unitId: string,
  deviceToken?: string | null
): Promise<DeviceAccessCheckResult> {
  const [existing, activeCount] = await Promise.all([
    deviceToken
      ? prisma.unitDeviceAccess.findFirst({
          where: { unitId, deviceToken },
        })
      : Promise.resolve(null),
    prisma.unitDeviceAccess.count({
      where: { unitId },
    }),
  ]);

  if (existing) {
    return {
      allowed: true,
      isRegistered: true,
      device: {
        id: existing.id,
        deviceToken: existing.deviceToken,
        label: existing.label,
        email: existing.email,
        hasPush: Boolean(
          existing.pushEndpoint && existing.pushP256dh && existing.pushAuth
        ),
        lastSeenAt: existing.lastSeenAt,
        createdAt: existing.createdAt,
      },
      activeCount,
      maxDevices: MAX_DEVICES_PER_UNIT,
    };
  }

  return {
    allowed: activeCount < MAX_DEVICES_PER_UNIT,
    isRegistered: false,
    device: null,
    activeCount,
    maxDevices: MAX_DEVICES_PER_UNIT,
  };
}

/**
 * Mendaftarkan perangkat baru ke unit (jika slot < 4) atau memverifikasi
 * perangkat yang sudah terdaftar dan memperbarui lastSeenAt.
 */
export async function registerOrVerifyUnitDevice(
  unitId: string,
  incomingToken?: string | null,
  label?: string | null
): Promise<DeviceAccessCheckResult> {
  if (incomingToken) {
    const existing = await prisma.unitDeviceAccess.findFirst({
      where: { unitId, deviceToken: incomingToken },
    });

    if (existing) {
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
