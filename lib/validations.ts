import { z } from "zod";
import {
  DamageCategory,
  ReportStatus,
  ServiceType,
  DeviceMode,
} from "@/generated/prisma/enums";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email wajib diisi")
    .email("Format email tidak valid"),
  password: z.string().min(1, "Password wajib diisi"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const createUnitSchema = z.object({
  blockCode: z.string().trim().min(1, "Kode blok wajib diisi (misal: A-01)"),
  cluster: z.string().trim().min(1, "Klaster / Blok wajib diisi (misal: Blok A)"),
  houseType: z.string().trim().min(1, "Tipe rumah wajib diisi (misal: Tipe 36/72)"),
  qrToken: z.string().trim().optional(),
  ownerName: z.string().trim().optional().nullable(),
  bastDate: z.coerce.date({
    message: "Format tanggal BAST tidak valid",
  }),
  warrantyDays: z.coerce
    .number()
    .int()
    .positive("Durasi garansi harus lebih besar dari 0")
    .default(100),
});

export type CreateUnitInput = z.infer<typeof createUnitSchema>;

export const createReportSchema = z.object({
  unitId: z.string().min(1, "Unit ID wajib diisi"),
  category: z.nativeEnum(DamageCategory, {
    message: "Kategori kerusakan tidak valid",
  }),
  subIssues: z.union([
    z.array(z.string()).min(1, "Pilih minimal satu gejala kerusakan"),
    z.string().min(1, "Gejala kerusakan wajib diisi"),
  ]),
  description: z.string().optional().nullable(),
  photoUrl: z
    .string()
    .url("Format URL foto tidak valid")
    .optional()
    .or(z.literal(""))
    .nullable(),
  reporterWa: z.string().trim().optional().nullable(),
  serviceType: z
    .nativeEnum(ServiceType)
    .default(ServiceType.WARRANTY)
    .optional(),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;

export const updateReportSchema = z.object({
  status: z.nativeEnum(ReportStatus).optional(),
  repairNote: z.string().optional().nullable(),
  serviceType: z.nativeEnum(ServiceType).optional(),
  category: z.nativeEnum(DamageCategory).optional(),
  subIssues: z
    .union([z.array(z.string()), z.string()])
    .optional(),
  description: z.string().optional().nullable(),
  photoUrl: z
    .string()
    .url("Format URL foto tidak valid")
    .optional()
    .or(z.literal(""))
    .nullable(),
  reporterWa: z.string().trim().optional().nullable(),
});

export type UpdateReportInput = z.infer<typeof updateReportSchema>;

export const iotTelemetrySchema = z.object({
  deviceId: z.string().optional(),
  deviceCode: z.string().optional(),
  deviceKey: z.string().optional(),
  temperature: z.coerce.number(),
  humidity: z.coerce.number(),
  lightLux: z.coerce.number().default(0),
  gasLevel: z.coerce.number(),
});

export type IotTelemetryInput = z.infer<typeof iotTelemetrySchema>;

export const reassignDeviceSchema = z.object({
  deviceId: z.string().min(1, "Device ID wajib diisi"),
  unitId: z.string().trim().nullable().optional(),
  mode: z.nativeEnum(DeviceMode).optional(),
  isActive: z.boolean().optional(),
});

export type ReassignDeviceInput = z.infer<typeof reassignDeviceSchema>;
