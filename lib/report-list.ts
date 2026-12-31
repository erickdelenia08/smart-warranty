import prisma from "./prisma";
import { getPlainLanguageSensorHint } from "./constants";
import type { Prisma } from "@/generated/prisma/client";

/** Relasi unit yang dibutuhkan tampilan laporan di dashboard. */
export const REPORT_UNIT_INCLUDE = {
  unit: {
    select: {
      id: true,
      blockCode: true,
      cluster: true,
      houseType: true,
      ownerName: true,
      hasSensor: true,
      devices: {
        where: { isActive: true },
        select: { id: true },
      },
      sensorLogs: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          temperature: true,
          humidity: true,
          gasLevel: true,
          alertLevel: true,
        },
      },
    },
  },
} satisfies Prisma.DamageReportInclude;

type ReportWithUnit = Omit<
  Prisma.DamageReportGetPayload<{ include: typeof REPORT_UNIT_INCLUDE }>,
  "photoUrl" | "repairPhotoUrl"
>;

/** Bentuk laporan untuk dashboard, tanpa isi foto. */
export function toDashboardReport(
  r: ReportWithUnit,
  photos: { hasPhoto: boolean; hasRepairPhoto: boolean }
) {
  const hasIot = r.unit.hasSensor || r.unit.devices.length > 0;
  const latestSensor = r.unit.sensorLogs[0] ?? null;

  return {
    id: r.id,
    unitId: r.unitId,
    category: r.category,
    customCategory: r.customCategory,
    subIssues: r.subIssues,
    description: r.description,
    hasPhoto: photos.hasPhoto,
    hasRepairPhoto: photos.hasRepairPhoto,
    reporterWa: r.reporterWa,
    serviceType: r.serviceType,
    status: r.status,
    technicianName: r.technicianName,
    repairNote: r.repairNote,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    sensorHint: getPlainLanguageSensorHint(latestSensor, hasIot),
    unit: {
      id: r.unit.id,
      blockCode: r.unit.blockCode,
      cluster: r.unit.cluster,
      houseType: r.unit.houseType,
      ownerName: r.unit.ownerName,
    },
  };
}

/**
 * Daftar laporan untuk dashboard. Kolom foto (bisa berupa data URL base64 besar)
 * tidak pernah dibaca dari database; hanya ada/tidaknya.
 */
export async function getDashboardReportList(
  where: Prisma.DamageReportWhereInput = {}
) {
  const [reports, withPhoto, withRepairPhoto] = await Promise.all([
    prisma.damageReport.findMany({
      where,
      omit: { photoUrl: true, repairPhotoUrl: true },
      include: REPORT_UNIT_INCLUDE,
      orderBy: { createdAt: "desc" },
    }),
    prisma.damageReport.findMany({
      where: { AND: [where, { photoUrl: { not: null } }, { photoUrl: { not: "" } }] },
      select: { id: true },
    }),
    prisma.damageReport.findMany({
      where: {
        AND: [where, { repairPhotoUrl: { not: null } }, { repairPhotoUrl: { not: "" } }],
      },
      select: { id: true },
    }),
  ]);

  const photoIds = new Set(withPhoto.map((r) => r.id));
  const repairIds = new Set(withRepairPhoto.map((r) => r.id));

  return reports.map((r) =>
    toDashboardReport(r, {
      hasPhoto: photoIds.has(r.id),
      hasRepairPhoto: repairIds.has(r.id),
    })
  );
}
