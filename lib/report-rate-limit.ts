/** Batas kirim laporan penghuni per unit (dihitung dari database). */
export const REPORT_RATE_LIMIT = 3;
export const REPORT_RATE_WINDOW_MS = 10 * 60 * 1000;

export function reportRateWindowStart(now: Date): Date {
  return new Date(now.getTime() - REPORT_RATE_WINDOW_MS);
}

export function isReportRateLimited(recentCount: number): boolean {
  return recentCount >= REPORT_RATE_LIMIT;
}
