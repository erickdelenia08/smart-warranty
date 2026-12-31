/** Jeda minimal antar peringatan bahaya ke staf untuk satu unit. */
export const STAFF_DANGER_COOLDOWN_MS = 5 * 60 * 1000;

export interface StaffDangerAlertInput {
  unitId: string;
  blockCode: string;
  cluster: string;
  gasLevel: number;
}

export function buildStaffDangerPayload(input: StaffDangerAlertInput) {
  return {
    title: `BAHAYA Gas • Blok ${input.blockCode}`,
    body: `Sensor membaca gas ${input.gasLevel.toFixed(0)} ppm di ${input.cluster}. Segera periksa.`,
    // Ringkasan dapat dibuka DEVELOPER maupun TEKNISI
    url: "/dashboard",
    tag: `staff-danger-${input.unitId}`,
  };
}
