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

export const OWNER_NAME_MAX_LENGTH = 100;

export const createUnitSchema = z.object({
  blockCode: z
    .string()
    .trim()
    .min(1, "Kode blok wajib diisi (misal: A-01)")
    .max(50, "Kode blok maksimal 50 karakter"),
  cluster: z
    .string()
    .trim()
    .min(1, "Klaster / Blok wajib diisi (misal: Blok A)")
    .max(100, "Klaster maksimal 100 karakter"),
  houseType: z
    .string()
    .trim()
    .min(1, "Tipe rumah wajib diisi (misal: Tipe 36/72)")
    .max(100, "Tipe rumah maksimal 100 karakter"),
  qrToken: z
    .string()
    .trim()
    .max(120, "Token QR maksimal 120 karakter")
    .optional(),
  ownerName: z
    .string()
    .trim()
    .max(
      OWNER_NAME_MAX_LENGTH,
      `Nama pemilik maksimal ${OWNER_NAME_MAX_LENGTH} karakter`
    )
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null)),
  bastDate: z.coerce.date({
    message: "Format tanggal BAST tidak valid",
  }),
  warrantyDays: z.coerce
    .number()
    .int("Durasi garansi harus berupa bilangan bulat")
    .positive("Durasi garansi harus lebih besar dari 0")
    .default(100),
  hasSensor: z.boolean().optional().default(false),
  deviceId: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null)),
});

export type CreateUnitInput = z.infer<typeof createUnitSchema>;

export const updateUnitSensorSchema = z
  .object({
    hasSensor: z.boolean({
      error: "Status pemakaian sensor (hasSensor) wajib berupa boolean",
    }),
    deviceId: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null)),
  })
  .strict();

export type UpdateUnitSensorInput = z.infer<typeof updateUnitSensorSchema>;

export const updateUnitOwnerSchema = z
  .object({
    ownerName: z
      .string({
        error: "Nama pemilik harus berupa teks atau null",
      })
      .trim()
      .max(
        OWNER_NAME_MAX_LENGTH,
        `Nama pemilik maksimal ${OWNER_NAME_MAX_LENGTH} karakter`
      )
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null)),
  })
  .strict();

export type UpdateUnitOwnerInput = z.infer<typeof updateUnitOwnerSchema>;

export const revokeUnitAccessSchema = z
  .object({
    ownerAction: z.enum(["CLEAR", "REPLACE"]).default("CLEAR"),
    newOwnerName: z
      .string({
        error: "Nama pemilik baru harus berupa teks",
      })
      .trim()
      .max(
        OWNER_NAME_MAX_LENGTH,
        `Nama pemilik baru maksimal ${OWNER_NAME_MAX_LENGTH} karakter`
      )
      .optional()
      .nullable(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const trimmed = data.newOwnerName?.trim() ?? "";
    if (data.ownerAction === "REPLACE" && trimmed.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["newOwnerName"],
        message: "Nama pemilik baru wajib diisi saat memilih opsi ganti pemilik",
      });
    }
    if (data.ownerAction === "CLEAR" && trimmed.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["newOwnerName"],
        message:
          "Nama pemilik baru harus kosong saat memilih opsi kosongkan pemilik",
      });
    }
  });

export type RevokeUnitAccessInput = z.infer<typeof revokeUnitAccessSchema>;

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

const MAX_REPAIR_DATA_URL_LENGTH = 3 * 1024 * 1024; // ~2 MB biner dalam Base64

export function isValidRepairPhotoUrl(value: string): boolean {
  if (!value) return false;

  if (value.startsWith("/uploads/")) {
    return /^\/uploads\/[A-Za-z0-9._-]+$/.test(value) && !value.includes("..");
  }

  if (value.startsWith("data:image/")) {
    if (value.length > MAX_REPAIR_DATA_URL_LENGTH) return false;
    return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(value);
  }

  if (value.startsWith("https://") || value.startsWith("http://")) {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  }

  return false;
}

export const updateReportSchema = z.object({
  status: z.nativeEnum(ReportStatus).optional(),
  repairNote: z.string().optional().nullable(),
  repairPhotoUrl: z
    .string()
    .trim()
    .refine(
      isValidRepairPhotoUrl,
      "URL foto perbaikan harus berupa path /uploads/..., data URL gambar (JPG/PNG/WEBP), atau URL http(s) yang valid"
    )
    .or(z.literal(""))
    .nullable()
    .optional(),
  removeRepairPhoto: z.boolean().optional(),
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

export const createIotDeviceSchema = z
  .object({
    deviceCode: z
      .string({ error: "Kode perangkat wajib diisi" })
      .trim()
      .min(1, "Kode perangkat wajib diisi (misal: KIT-ESP32-03)")
      .max(50, "Kode perangkat maksimal 50 karakter")
      .regex(
        /^[A-Za-z0-9_-]+$/,
        "Kode perangkat hanya boleh berisi huruf, angka, tanda hubung (-), atau underscore (_)"
      ),
    deviceKey: z
      .string()
      .trim()
      .max(120, "Device key maksimal 120 karakter")
      .optional()
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null))
      .refine(
        (val) => val === null || val.length >= 8,
        "Device key minimal 8 karakter jika diisi manual"
      ),
    mode: z.nativeEnum(DeviceMode).default(DeviceMode.RETENTION_KIT),
    unitId: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null)),
  })
  .strict();

export type CreateIotDeviceInput = z.infer<typeof createIotDeviceSchema>;

export const reassignDeviceSchema = z.object({
  deviceId: z.string().min(1, "Device ID wajib diisi"),
  unitId: z.string().trim().nullable().optional(),
  mode: z.nativeEnum(DeviceMode).optional(),
  isActive: z.boolean().optional(),
});

export type ReassignDeviceInput = z.infer<typeof reassignDeviceSchema>;
