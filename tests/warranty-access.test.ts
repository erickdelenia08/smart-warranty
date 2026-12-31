import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { getWarrantyStatus } from "@/lib/constants";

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
