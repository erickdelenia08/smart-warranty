import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { getWarrantyStatus } from "@/lib/constants";
import { verifyImageMagicBytes } from "@/lib/upload-security";

describe("getWarrantyStatus — gate akses garansi", () => {
  it("aktif (isActive: true) ketika masih berada dalam durasi garansi", () => {
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    const status = getWarrantyStatus(tenDaysAgo, 100);
    assert.equal(status.isActive, true);
    assert.ok(status.remainingDays >= 89 && status.remainingDays <= 91);
  });

  it("kedaluwarsa (isActive: false, remainingDays: 0) ketika masa garansi telah lewat", () => {
    const longAgo = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);
    const status = getWarrantyStatus(longAgo, 100);
    assert.equal(status.isActive, false);
    assert.equal(status.remainingDays, 0);
  });

  it("kedaluwarsa tepat saat sudah melewati batas akhir garansi", () => {
    const justExpired = new Date(Date.now() - 100 * 24 * 60 * 60 * 1000 - 1000);
    const status = getWarrantyStatus(justExpired, 100);
    assert.equal(status.isActive, false);
    assert.equal(status.remainingDays, 0);
  });
});

describe("verifyImageMagicBytes — keamanan upload foto", () => {
  it("menerima magic bytes asli JPEG, PNG, dan WEBP", () => {
    const fakeJpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    const fakePng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const fakeWebp = Buffer.from([
      0x52, 0x49, 0x46, 0x46, 0x12, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);

    assert.equal(verifyImageMagicBytes(fakeJpeg, "image/jpeg"), true);
    assert.equal(verifyImageMagicBytes(fakePng, "image/png"), true);
    assert.equal(verifyImageMagicBytes(fakeWebp, "image/webp"), true);
  });

  it("menolak file HTML/SVG/script yang menyamar sebagai image/jpeg atau image/png", () => {
    const spoofedHtml = Buffer.from("<html><script>alert(1)</script></html>");
    const spoofedSvg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>");

    assert.equal(verifyImageMagicBytes(spoofedHtml, "image/jpeg"), false);
    assert.equal(verifyImageMagicBytes(spoofedSvg, "image/png"), false);
    assert.equal(verifyImageMagicBytes(spoofedSvg, "image/webp"), false);
    assert.equal(verifyImageMagicBytes(Buffer.from("tiny"), "image/jpeg"), false);
  });
});
