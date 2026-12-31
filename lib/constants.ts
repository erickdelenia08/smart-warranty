import { DamageCategory, AlertLevel } from "@/generated/prisma/enums";

export interface DamageCategoryMeta {
  key: DamageCategory;
  label: string;
  icon: string;
  quickChips: string[];
}

export const DAMAGE_CATEGORIES: Record<DamageCategory, DamageCategoryMeta> = {
  DINDING: {
    key: DamageCategory.DINDING,
    label: "Dinding",
    icon: "BrickWall",
    quickChips: [
      "Retak rambut",
      "Retak struktur",
      "Berjamur",
      "Lembap/rembes",
      "Cat mengelupas",
    ],
  },
  LANTAI: {
    key: DamageCategory.LANTAI,
    label: "Lantai",
    icon: "Grid",
    quickChips: [
      "Keramik pecah",
      "Keramik terangkat (popping)",
      "Nat rusak",
      "Permukaan miring",
    ],
  },
  PINTU: {
    key: DamageCategory.PINTU,
    label: "Pintu",
    icon: "DoorClosed",
    quickChips: [
      "Daun pintu seret",
      "Kunci/handle macet",
      "Engsel kendur",
      "Kusen lapuk/rayap",
    ],
  },
  PLAFON: {
    key: DamageCategory.PLAFON,
    label: "Plafon",
    icon: "PanelTop",
    quickChips: [
      "Bocor/bercak air",
      "Plafon jebol/melendut",
      "Sambungan retak",
      "List lepas",
    ],
  },
  JENDELA: {
    key: DamageCategory.JENDELA,
    label: "Jendela",
    icon: "AppWindow",
    quickChips: [
      "Jendela seret",
      "Siku/pengait rusak",
      "Kaca retak",
      "Sealant bocor saat hujan",
    ],
  },
  SANITASI: {
    key: DamageCategory.SANITASI,
    label: "Sanitasi",
    icon: "Droplets",
    quickChips: [
      "Saluran mampet",
      "Pipa/kran bocor",
      "Kloset bermasalah",
      "Bau saluran",
    ],
  },
  LAINNYA: {
    key: DamageCategory.LAINNYA,
    label: "Lainnya",
    icon: "PlusCircle",
    quickChips: [
      "Rusak / tidak berfungsi",
      "Bocor / rembes",
      "Longgar / lepas",
      "Retak / patah",
    ],
  },
};

export const DAMAGE_CATEGORY_LIST: DamageCategoryMeta[] = Object.values(DAMAGE_CATEGORIES);

export function getDamageCategoryLabel(
  category: DamageCategory,
  customCategory?: string | null
): string {
  if (category === DamageCategory.LAINNYA && customCategory?.trim()) {
    return customCategory.trim();
  }
  return DAMAGE_CATEGORIES[category]?.label || category;
}

export interface WarrantyStatusResult {
  isActive: boolean;
  remainingDays: number;
  expiredAt: Date;
}

/**
 * Menghitung status garansi unit berdasarkan tanggal BAST dan durasi garansi (hari).
 */
export function getWarrantyStatus(
  bastDate: Date | string,
  warrantyDays: number = 100
): WarrantyStatusResult {
  const bast = new Date(bastDate);
  const expiredAt = new Date(bast.getTime() + warrantyDays * 24 * 60 * 60 * 1000);
  const now = new Date();
  const diffMs = expiredAt.getTime() - now.getTime();
  const remainingDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const isActive = diffMs > 0;

  return {
    isActive,
    remainingDays: isActive ? Math.max(0, remainingDays) : 0,
    expiredAt,
  };
}

export interface SensorEvaluationInput {
  temperature: number;
  humidity: number;
  lightLux?: number;
  gasLevel: number;
}

/**
 * Lapis 1 (Rule-Based) Sensor Evaluation (selaras dengan firmware ESP32):
 * - DANGER jika gasLevel > 600
 * - WARNING jika gasLevel >= 400, humidity > 75, atau temperature > 34
 * - Selain itu NORMAL
 */
export function evaluateSensorAlert(reading: SensorEvaluationInput): AlertLevel {
  if (reading.gasLevel > 600) {
    return AlertLevel.DANGER;
  }
  if (
    reading.gasLevel >= 400 ||
    reading.humidity > 75 ||
    reading.temperature > 34
  ) {
    return AlertLevel.WARNING;
  }
  return AlertLevel.NORMAL;
}

const ALERT_SEVERITY: Record<AlertLevel, number> = {
  [AlertLevel.NORMAL]: 0,
  [AlertLevel.WARNING]: 1,
  [AlertLevel.DANGER]: 2,
};

/**
 * True jika tingkat bahaya naik dibanding log sebelumnya
 * (NORMAL → WARNING, NORMAL → DANGER, atau WARNING → DANGER).
 * Tanpa log sebelumnya dianggap NORMAL.
 */
export function isAlertEscalation(
  previous: AlertLevel | null | undefined,
  current: AlertLevel
): boolean {
  return ALERT_SEVERITY[current] > ALERT_SEVERITY[previous ?? AlertLevel.NORMAL];
}

export interface PlainLanguageSensorLogInput {
  temperature: number;
  humidity: number;
  gasLevel: number;
  alertLevel: AlertLevel | string;
}

/**
 * Mengembalikan 1 kalimat bahasa awam (tanpa angka mentah) untuk membantu teknisi
 * HANYA jika unit memakai sensor IoT dan kondisi sensor terakhir tidak NORMAL.
 * Mengembalikan null jika unit non-IoT atau kondisi sensor normal.
 */
export function getPlainLanguageSensorHint(
  latestSensorLog: PlainLanguageSensorLogInput | null | undefined,
  hasSensor: boolean
): string | null {
  if (!hasSensor || !latestSensorLog) {
    return null;
  }

  if (latestSensorLog.alertLevel === AlertLevel.NORMAL) {
    return null;
  }

  const findings: string[] = [];
  if (latestSensorLog.gasLevel >= 400) {
    findings.push("terdeteksi bau gas atau asap yang perlu segera dicek");
  }
  if (latestSensorLog.humidity > 75) {
    findings.push("ruangan terpantau cukup lembap");
  }
  if (latestSensorLog.temperature > 34) {
    findings.push("suhu ruangan terpantau cukup panas");
  }

  if (findings.length === 0) {
    return "Sensor rumah mendeteksi kondisi ruangan kurang nyaman, mohon ikut diperiksa saat kunjungan.";
  }

  if (findings.length === 1) {
    return `Catatan sensor rumah: ${findings[0]}, mohon ikut diperiksa saat kunjungan.`;
  }

  const last = findings.pop();
  return `Catatan sensor rumah: ${findings.join(", ")} serta ${last}, mohon ikut diperiksa saat kunjungan.`;
}
