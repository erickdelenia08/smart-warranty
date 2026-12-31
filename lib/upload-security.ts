/**
 * Verifikasi magic bytes asli berkas gambar untuk mencegah MIME spoofing
 * (mis. file HTML/SVG/script yang diganti ekstensi atau Content-Type menjadi image/jpeg).
 */
export function verifyImageMagicBytes(
  buffer: Buffer,
  expectedMimeType: string
): boolean {
  if (buffer.length < 12) return false;

  if (expectedMimeType === "image/jpeg") {
    // JPEG SOI marker: FF D8 FF
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (expectedMimeType === "image/png") {
    // PNG signature: 89 50 4E 47 0D 0A 1A 0A
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }

  if (expectedMimeType === "image/webp") {
    // RIFF....WEBP
    return (
      buffer[0] === 0x52 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x46 &&
      buffer[8] === 0x57 &&
      buffer[9] === 0x45 &&
      buffer[10] === 0x42 &&
      buffer[11] === 0x50
    );
  }

  return false;
}
