import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

/**
 * GET /api/public/units/[token]/manifest
 * Menghasilkan Web App Manifest unik per unit rumah sesuai token QR-nya.
 * Saat penghuni menambahkan halaman QR ke Layar Utama HP (Add to Home Screen),
 * pintasan tersebut membuka langsung halaman unik unitnya (/u/[token]),
 * terpisah dari halaman login Developer/Teknisi (/).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const safeToken = encodeURIComponent(token);
  const unitPath = `/u/${safeToken}`;

  const unit = await prisma.unit.findUnique({
    where: { qrToken: token },
    select: {
      blockCode: true,
      cluster: true,
    },
  });

  const name = unit
    ? `Smart Warranty — Blok ${unit.blockCode}`
    : "Smart Warranty Portal Unit";
  const shortName = unit ? `Blok ${unit.blockCode}` : "Portal Unit";
  const description = unit
    ? `Portal Layanan Penghuni, Garansi, & Sensor Rumah Blok ${unit.blockCode} (${unit.cluster})`
    : "Portal Layanan Penghuni, Garansi, & Pemantauan Sensor Rumah";

  const manifest = {
    id: unitPath,
    name,
    short_name: shortName,
    description,
    start_url: unitPath,
    scope: unitPath,
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#0f172a",
    orientation: "any",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any maskable",
      },
    ],
  };

  return new NextResponse(JSON.stringify(manifest), {
    status: 200,
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
