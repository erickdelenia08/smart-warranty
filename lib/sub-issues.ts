/**
 * Memecah gejala kerusakan menjadi daftar. Portal menyimpannya sebagai teks
 * dipisah koma, tetapi sebagian data lama berupa array JSON.
 */
export function parseSubIssues(raw: string | null | undefined): string[] {
  const text = (raw ?? "").trim();
  if (!text) return [];

  if (text.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      // Bukan JSON yang sah, lanjut dipecah dengan koma
    }
  }

  return text
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
