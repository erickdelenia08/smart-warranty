import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { generateUnitAiInsight } from "@/lib/ai";
import prisma from "@/lib/prisma";

/**
 * POST /api/ai/analyze
 * Memerlukan autentikasi role DEVELOPER.
 * Menerima { unitId }, langsung memanggil generateUnitAiInsight(unitId, "MANUAL")
 * dan mengembalikan hasilnya.
 */
export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.user.role !== "DEVELOPER") {
      return NextResponse.json(
        { error: "Akses ditolak: Hanya role DEVELOPER yang dapat memicu analisis AI manual" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const unitId = body?.unitId;

    if (!unitId || typeof unitId !== "string") {
      return NextResponse.json(
        { error: "Parameter 'unitId' wajib disertakan" },
        { status: 400 }
      );
    }

    const unit = await prisma.unit.findUnique({
      where: { id: unitId },
    });

    if (!unit) {
      return NextResponse.json(
        { error: "Unit properti tidak ditemukan" },
        { status: 404 }
      );
    }

    const aiRecommendation = await generateUnitAiInsight(unitId, "MANUAL");

    return NextResponse.json(aiRecommendation);
  } catch (error) {
    console.error("[API AI Analyze Error]:", error);
    return NextResponse.json(
      { error: "Gagal memproses analisis AI untuk unit ini" },
      { status: 500 }
    );
  }
}
