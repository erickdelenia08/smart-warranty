import { getWarrantyStatus } from "@/lib/constants";

export interface UnitDeviceSummary {
  id: string;
  deviceCode: string;
  mode: string;
  isActive: boolean;
  lastSeenAt: string | null;
}

export interface UnitWarrantySummary {
  isActive: boolean;
  remainingDays: number;
  expiredAt: string; // ISO-8601
}

export interface UnitRowItem {
  id: string;
  blockCode: string;
  cluster: string;
  houseType: string;
  ownerName: string | null;
  hasSensor: boolean;
  bastDate: string; // ISO-8601
  warrantyDays: number;
  qrToken: string;
  portalPath: string; // Canonical relative URL: "/u/${qrToken}"
  warranty: UnitWarrantySummary;
  devices: UnitDeviceSummary[];
  _count: {
    reports: number;
    sensorLogs: number;
    deviceAccesses?: number;
  };
}

export interface RevokeUnitAccessResponse {
  unit: UnitRowItem;
  previousQrTokenRevoked: true;
}

export interface RawUnitRecord {
  id: string;
  blockCode: string;
  cluster: string;
  houseType: string;
  ownerName: string | null;
  hasSensor?: boolean;
  bastDate: Date | string;
  warrantyDays: number;
  qrToken: string;
  devices?: Array<{
    id: string;
    deviceCode: string;
    mode: string;
    isActive: boolean;
    lastSeenAt: Date | string | null;
  }>;
  _count?: {
    reports: number;
    sensorLogs: number;
    deviceAccesses?: number;
  };
}

/**
 * Prisma include clause standar agar semua query unit (page & API)
 * selalu mengambil relasi devices aktif dan _count secara seragam.
 */
export const UNIT_ROW_INCLUDE = {
  devices: {
    where: { isActive: true },
    select: {
      id: true,
      deviceCode: true,
      mode: true,
      isActive: true,
      lastSeenAt: true,
    },
  },
  _count: {
    select: {
      reports: true,
      sensorLogs: true,
      deviceAccesses: true,
    },
  },
} as const;

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

export function buildUnitPortalPath(qrToken: string): string {
  return `/u/${qrToken}`;
}

export function normalizeOwnerName(
  value: string | null | undefined
): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Menghasilkan qrToken acak 96-bit CSPRNG dengan format:
 *   unit-<sanitizedBlock>-<24-hex-chars>
 * Jika previousToken diberikan, dijamin hasil tidak sama dengan previousToken.
 */
export function generateUnitQrToken(
  blockCode: string,
  previousToken?: string
): string {
  const sanitizedBlock =
    blockCode
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "property";

  let token = "";
  do {
    const bytes = new Uint8Array(12);
    globalThis.crypto.getRandomValues(bytes);
    const randomHex = Array.from(bytes, (b) =>
      b.toString(16).padStart(2, "0")
    ).join("");
    token = `unit-${sanitizedBlock}-${randomHex}`;
  } while (previousToken && token === previousToken);

  return token;
}

/**
 * Memformat record Unit mentah (dari Prisma atau mock unit test) menjadi
 * Canonical UnitRowItem lengkap dengan portalPath dan status garansi akurat.
 * Parameter opsional `now` disediakan agar unit test deterministik tanpa flaky clock.
 */
export function formatUnitRowItem(
  unit: RawUnitRecord,
  now?: Date
): UnitRowItem {
  const bastDateObj = new Date(unit.bastDate);
  let warranty: UnitWarrantySummary;

  if (now) {
    const expiredAt = new Date(
      bastDateObj.getTime() + unit.warrantyDays * 24 * 60 * 60 * 1000
    );
    const diffMs = expiredAt.getTime() - now.getTime();
    const isActive = diffMs > 0;
    const remainingDays = isActive
      ? Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)))
      : 0;
    warranty = {
      isActive,
      remainingDays,
      expiredAt: expiredAt.toISOString(),
    };
  } else {
    const computed = getWarrantyStatus(bastDateObj, unit.warrantyDays);
    warranty = {
      isActive: computed.isActive,
      remainingDays: computed.remainingDays,
      expiredAt: computed.expiredAt.toISOString(),
    };
  }

  const formattedDevices = (unit.devices ?? []).map((d) => ({
    id: d.id,
    deviceCode: d.deviceCode,
    mode: d.mode,
    isActive: d.isActive,
    lastSeenAt: d.lastSeenAt ? new Date(d.lastSeenAt).toISOString() : null,
  }));

  return {
    id: unit.id,
    blockCode: unit.blockCode,
    cluster: unit.cluster,
    houseType: unit.houseType,
    ownerName: unit.ownerName,
    hasSensor:
      unit.hasSensor !== undefined
        ? Boolean(unit.hasSensor)
        : formattedDevices.some((d) => d.isActive),
    bastDate: bastDateObj.toISOString(),
    warrantyDays: unit.warrantyDays,
    qrToken: unit.qrToken,
    portalPath: buildUnitPortalPath(unit.qrToken),
    warranty,
    devices: formattedDevices,
    _count: {
      reports: unit._count?.reports ?? 0,
      sensorLogs: unit._count?.sensorLogs ?? 0,
      ...(unit._count?.deviceAccesses !== undefined
        ? { deviceAccesses: unit._count.deviceAccesses }
        : {}),
    },
  };
}

/**
 * Helper parsing JSON aman agar request dengan malformed JSON menghasilkan 400 (bukan 500).
 * Jika allowEmpty = true dan body string kosong, mengembalikan `{ ok: true, data: {} }`.
 */
export async function safeParseJsonBody(
  request: Request,
  options: { allowEmpty?: boolean } = {}
): Promise<{ ok: true; data: unknown } | { ok: false }> {
  try {
    const rawText = await request.text();
    if (rawText.trim() === "") {
      return options.allowEmpty ? { ok: true, data: {} } : { ok: false };
    }
    const parsed: unknown = JSON.parse(rawText);
    return { ok: true, data: parsed };
  } catch {
    return { ok: false };
  }
}

/**
 * Mengecek apakah error berasal dari pelanggaran unique constraint Prisma (P2002)
 * tanpa meng-import Prisma runtime.
 */
export function isPrismaUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}
