import prisma from "./prisma";

export interface AiInsightResult {
  riskScore: number;
  residentAdvice: string;
  developerAdvice: string;
}

/**
 * Fallback lokal cerdas (Rule-Based Expert System) jika API AI eksternal
 * tidak tersedia atau API key belum diisi.
 */
function generateLocalRuleBasedInsight(
  unitBlock: string,
  cluster: string,
  logs: {
    avgTemp: number;
    maxTemp: number;
    avgHum: number;
    maxHum: number;
    maxGas: number;
  },
  unitReports: { category: string; subIssues: string }[],
  clusterReportsCount: number
): AiInsightResult {
  let riskScore = 15;
  const residentPoints: string[] = [];
  const developerPoints: string[] = [];

  // 1. Evaluasi Kelembapan & Suhu
  if (logs.maxHum > 75) {
    riskScore += 30;
    residentPoints.push(
      `Kelembapan puncak mencapai ${logs.maxHum.toFixed(1)}%. Buka ventilasi atau hidupkan exhaust fan secara berkala (terutama siang hari) untuk mencegah tumbuhnya jamur dinding.`
    );
    developerPoints.push(
      `Anomali kelembapan tinggi (>75%) terdeteksi di Unit ${unitBlock}. Cek sirkulasi udara dan periksa potensi rembesan tersembunyi pada dak/dinding samping.`
    );
  } else if (logs.maxHum > 65) {
    riskScore += 15;
    residentPoints.push(
      `Kelembapan udara ruangan rata-rata ${logs.avgHum.toFixed(1)}% (cukup lembap). Pertahankan aliran udara alami di dalam rumah.`
    );
  }

  if (logs.maxTemp > 34) {
    riskScore += 15;
    residentPoints.push(
      `Suhu puncak mencapai ${logs.maxTemp.toFixed(1)}°C. Hindari paparan panas berlebih dan pastikan ventilasi atap berfungsi optimal.`
    );
  }

  // 2. Evaluasi Gas/Kualitas Udara
  if (logs.maxGas > 600) {
    riskScore += 40;
    residentPoints.push(
      `Level gas terdeteksi tinggi (${logs.maxGas.toFixed(0)} ppm). Segera periksa tabung gas dapur, saluran pipa, atau sirkulasi area tertutup.`
    );
    developerPoints.push(
      `Peringatan gas level kritis (${logs.maxGas.toFixed(0)} ppm). Verifikasi jalur pipa dapur dan ventilasi ground floor.`
    );
  } else if (logs.maxGas >= 400) {
    riskScore += 20;
    residentPoints.push(
      `Terdeteksi peningkatan gas/uap pada level waspada (${logs.maxGas.toFixed(0)} ppm). Buka jendela atau ventilasi dapur dan periksa kompor serta regulator tabung gas.`
    );
    developerPoints.push(
      `Peringatan gas level waspada (${logs.maxGas.toFixed(0)} ppm) di Unit ${unitBlock}. Pantau sirkulasi dapur dan saluran pembuangan.`
    );
  }

  // 3. Evaluasi Korelasi Laporan Kerusakan
  if (unitReports.length > 0) {
    riskScore += Math.min(30, unitReports.length * 10);
    const hasLeak = unitReports.some(
      (r) =>
        r.category === "PLAFON" ||
        r.category === "DINDING" ||
        r.subIssues.toLowerCase().includes("bocor") ||
        r.subIssues.toLowerCase().includes("rembes")
    );

    if (hasLeak && logs.maxHum > 70) {
      riskScore += 15;
      developerPoints.push(
        `Korelasi tinggi: Terdapat laporan kebocoran/rembesan bersamaan dengan tren kelembapan tinggi di Unit ${unitBlock}. Prioritaskan inspeksi waterproofing atap dan talang beton.`
      );
    } else {
      developerPoints.push(
        `Terdapat ${unitReports.length} laporan kerusakan aktif pada unit ini yang sedang menunggu atau dalam penanganan teknisi.`
      );
    }
  }

  // 4. Evaluasi Tren Klaster
  if (clusterReportsCount > 2) {
    riskScore += 10;
    developerPoints.push(
      `Terdeteksi ${clusterReportsCount} laporan aktif di ${cluster}. Disarankan inspeksi preventif kolektif untuk utilitas umum dan talang air blok.`
    );
  }

  if (residentPoints.length === 0) {
    residentPoints.push(
      "Kondisi lingkungan mikro unit saat ini terpantau stabil dalam batas kenyamanan normal. Lakukan perawatan rutin pada sirkulasi udara dan saluran sanitasi."
    );
  }

  if (developerPoints.length === 0) {
    developerPoints.push(
      `Unit ${unitBlock} dalam kondisi normal tanpa indikasi anomali struktural atau lingkungan kritis.`
    );
  }

  return {
    riskScore: Math.min(100, Math.max(5, Math.round(riskScore))),
    residentAdvice: residentPoints.join(" "),
    developerAdvice: developerPoints.join(" "),
  };
}

function parseAiJson(rawText: string): AiInsightResult | null {
  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    const parsed = JSON.parse(cleaned) as Partial<AiInsightResult>;
    if (
      typeof parsed.riskScore === "number" &&
      typeof parsed.residentAdvice === "string" &&
      typeof parsed.developerAdvice === "string"
    ) {
      return {
        riskScore: Math.min(100, Math.max(0, Math.round(parsed.riskScore))),
        residentAdvice: parsed.residentAdvice.trim(),
        developerAdvice: parsed.developerAdvice.trim(),
      };
    }
  } catch (err) {
    console.warn("[AI JSON Parse Failed]:", err);
  }
  return null;
}

/**
 * Mengirim request ke API AI (Gemini atau OpenAI) jika API key tersedia.
 */
async function callAiApi(prompt: string): Promise<AiInsightResult | null> {
  const geminiApiKey = process.env.GEMINI_API_KEY;
  const geminiModel = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const openaiApiKey = process.env.OPENAI_API_KEY;

  if (geminiApiKey) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-goog-api-key": geminiApiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        const errBody = await res.text();
        console.warn(`[AI Gemini Error]: ${res.status} ${errBody}`);
      } else {
        const json = await res.json();
        const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = parseAiJson(rawText);
          if (parsed) return parsed;
        }
      }
    } catch (err) {
      console.warn("[AI Gemini Call Failed]:", err);
    }
  }

  if (openaiApiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiApiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            {
              role: "system",
              content:
                "You are an expert AI building maintenance and IoT telemetry analyst for a property developer. Output pure JSON format: { riskScore: number (0-100), residentAdvice: string (in Indonesian), developerAdvice: string (in Indonesian) }.",
            },
            { role: "user", content: prompt },
          ],
          response_format: { type: "json_object" },
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        const errBody = await res.text();
        console.warn(`[AI OpenAI Error]: ${res.status} ${errBody}`);
      } else {
        const json = await res.json();
        const rawText = json?.choices?.[0]?.message?.content;
        if (rawText) {
          const parsed = parseAiJson(rawText);
          if (parsed) return parsed;
        }
      }
    } catch (err) {
      console.warn("[AI OpenAI Call Failed]:", err);
    }
  }

  return null;
}

/**
 * Menghasilkan analisis AI (atau fallback cerdas) untuk unit tertentu,
 * menyimpan hasilnya ke tabel AiRecommendation, dan mengembalikan record tersebut.
 */
export async function generateUnitAiInsight(
  unitId: string,
  triggerSource: "AUTO_ANOMALY" | "MANUAL" | "SCHEDULED"
) {
  // 1. Ambil data Unit
  const unit = await prisma.unit.findUnique({
    where: { id: unitId },
  });

  if (!unit) {
    throw new Error(`Unit dengan ID ${unitId} tidak ditemukan.`);
  }

  // 2. Ambil 20 SensorLog terakhir dari unit
  const recentLogs = await prisma.sensorLog.findMany({
    where: { unitId },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  // 3. Ambil laporan kerusakan aktif dari unit terkait
  const unitReports = await prisma.damageReport.findMany({
    where: {
      unitId,
      status: { in: ["PENDING", "IN_PROGRESS"] },
    },
    select: {
      category: true,
      subIssues: true,
      description: true,
      status: true,
    },
  });

  // 4. Ambil laporan kerusakan aktif dari klaster yang sama
  const clusterReports = await prisma.damageReport.findMany({
    where: {
      unit: { cluster: unit.cluster },
      status: { in: ["PENDING", "IN_PROGRESS"] },
    },
    select: {
      id: true,
    },
  });

  // 5. Agregasi data sensor
  let avgTemp = 28.0;
  let maxTemp = 28.0;
  let avgHum = 60.0;
  let maxHum = 60.0;
  let maxGas = 150.0;
  let avgLux = 150.0;

  if (recentLogs.length > 0) {
    const sumTemp = recentLogs.reduce((acc, log) => acc + log.temperature, 0);
    const sumHum = recentLogs.reduce((acc, log) => acc + log.humidity, 0);
    const sumLux = recentLogs.reduce((acc, log) => acc + log.lightLux, 0);

    avgTemp = sumTemp / recentLogs.length;
    avgHum = sumHum / recentLogs.length;
    avgLux = sumLux / recentLogs.length;

    maxTemp = Math.max(...recentLogs.map((l) => l.temperature));
    maxHum = Math.max(...recentLogs.map((l) => l.humidity));
    maxGas = Math.max(...recentLogs.map((l) => l.gasLevel));
  }

  const logStats = { avgTemp, maxTemp, avgHum, maxHum, maxGas };

  // 6. Susun prompt untuk LLM
  const prompt = `
Analisis kondisi unit properti berikut:
- Kode Unit: ${unit.blockCode} (${unit.cluster}, ${unit.houseType})
- Telemetri 20 Log Terakhir:
  - Suhu Rata-rata: ${avgTemp.toFixed(1)}°C (Maks: ${maxTemp.toFixed(1)}°C)
  - Kelembapan Rata-rata: ${avgHum.toFixed(1)}% (Maks: ${maxHum.toFixed(1)}%)
  - Gas Level Puncak: ${maxGas.toFixed(0)} ppm
  - Cahaya Rata-rata: ${avgLux.toFixed(0)} lux
- Laporan Kerusakan Aktif di Unit Ini (${unitReports.length}):
  ${unitReports.map((r) => `- [${r.category}] ${r.subIssues}: ${r.description || "-"}`).join("\n  ") || "Tidak ada laporan aktif"}
- Total Laporan Aktif di Klaster ${unit.cluster}: ${clusterReports.length} laporan

Format output WAJIB JSON murni tanpa markdown formatting:
{
  "riskScore": (integer 0-100 estimasi risiko kerusakan struktural/kebocoran/keamanan),
  "residentAdvice": "(Saran bahasa Indonesia ramah & praktis untuk penghuni agar rumah terawat)",
  "developerAdvice": "(Rekomendasi teknis bahasa Indonesia untuk tim pemeliharaan/developer terkait tindakan preventif/inspeksi)"
}
`.trim();

  // 7. Coba panggil AI API, gunakan fallback cerdas jika tidak ada response/gagal
  let insight = await callAiApi(prompt);
  if (!insight) {
    insight = generateLocalRuleBasedInsight(
      unit.blockCode,
      unit.cluster,
      logStats,
      unitReports,
      clusterReports.length
    );
  }

  // 8. Simpan ke database AiRecommendation
  const recommendation = await prisma.aiRecommendation.create({
    data: {
      unitId: unit.id,
      riskScore: insight.riskScore,
      residentAdvice: insight.residentAdvice,
      developerAdvice: insight.developerAdvice,
      triggerSource,
    },
  });

  return recommendation;
}
