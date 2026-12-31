import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  isValidRepairPhotoUrl,
  updateReportSchema,
} from "@/lib/validations";

describe("updateReportSchema — repairPhotoUrl", () => {
  it("menerima data URL gambar valid (jpeg, png, webp)", () => {
    const validDataUrls = [
      "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=",
    ];

    for (const url of validDataUrls) {
      assert.equal(isValidRepairPhotoUrl(url), true, `harus valid: ${url}`);
      const parsed = updateReportSchema.safeParse({ repairPhotoUrl: url });
      assert.equal(parsed.success, true, `schema harus menerima: ${url}`);
    }
  });

  it("menerima path /uploads/..., URL https://..., dan null", () => {
    const validValues: Array<string | null> = [
      "/uploads/repair-proof-01.jpg",
      "https://cdn.example.com/repairs/proof.webp",
      "http://localhost:3000/uploads/proof.png",
      null,
    ];

    for (const value of validValues) {
      const parsed = updateReportSchema.safeParse({ repairPhotoUrl: value });
      assert.equal(
        parsed.success,
        true,
        `schema harus menerima: ${String(value)}`
      );
    }
  });

  it("menerima string kosong ('') pada repairPhotoUrl", () => {
    const parsed = updateReportSchema.safeParse({ repairPhotoUrl: "" });
    assert.equal(
      parsed.success,
      true,
      "schema harus menerima string kosong pada repairPhotoUrl"
    );
  });

  it("mendukung field opsional removeRepairPhoto dan pembaruan tanpa repairPhotoUrl", () => {
    const omitPhoto = updateReportSchema.safeParse({
      status: "RESOLVED",
      repairNote: "Perbaikan selesai",
    });
    assert.equal(omitPhoto.success, true);

    const removeFlag = updateReportSchema.safeParse({
      removeRepairPhoto: true,
    });
    assert.equal(removeFlag.success, true);
  });

  it("menolak payload berbahaya atau format invalid pada repairPhotoUrl", () => {
    const invalidPayloads = [
      "javascript:alert(1)",
      "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
      "data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIj48L3N2Zz4=",
      "bukan-url-foto-valid",
      "/uploads/../etc/passwd",
      "/uploads/nested/dir/photo.jpg",
      "ftp://example.com/photo.jpg",
      `data:image/jpeg;base64,${"A".repeat(3 * 1024 * 1024 + 10)}`,
    ];

    for (const payload of invalidPayloads) {
      assert.equal(
        isValidRepairPhotoUrl(payload),
        false,
        `harus ditolak isValidRepairPhotoUrl: ${payload.slice(0, 60)}`
      );
      const parsed = updateReportSchema.safeParse({ repairPhotoUrl: payload });
      assert.equal(
        parsed.success,
        false,
        `schema harus menolak: ${payload.slice(0, 60)}`
      );
    }
  });
});
