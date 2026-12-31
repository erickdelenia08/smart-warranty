import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getOverviewAiInsightsData } from "@/lib/ai";
import { NO_STORE_HEADERS } from "@/lib/units";

/**
 * GET /api/ai/insights
 * Terbuka untuk role DEVELOPER dan TEKNISI.
 * Read-only refresh (Opsi 3): mengambil daftar unit terpisah untuk mode
 * Anomali IoT dan Laporan User beserta saran AI terbaru masing-masing
 * dari database (tanpa memanggil Gemini API dan tanpa mengirim notifikasi).
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const role = session.user.role;
    if (role !== "DEVELOPER" && role !== "TEKNISI") {
      return NextResponse.json(
        { error: "Akses ditolak: role tidak memiliki wewenang" },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const data = await getOverviewAiInsightsData();

    return NextResponse.json(data, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("[API GET AI Insights Error]:", error);
    return NextResponse.json(
      { error: "Gagal memuat saran AI terbaru" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
