import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { buildStaffDangerPayload } from "@/lib/staff-alert";
import {
  isReportRateLimited,
  reportRateWindowStart,
} from "@/lib/report-rate-limit";

describe("buildStaffDangerPayload", () => {
  it("mengarah ke /dashboard dan memakai tag per unit", () => {
    const payload = buildStaffDangerPayload({
      unitId: "u1",
      blockCode: "A-01",
      cluster: "Blok A",
      gasLevel: 700.4,
    });
    assert.equal(payload.url, "/dashboard");
    assert.equal(payload.tag, "staff-danger-u1");
    assert.match(payload.title, /A-01/);
    assert.match(payload.body, /700 ppm/);
  });
});

describe("batas kirim laporan", () => {
  it("menolak mulai laporan ke-4 dalam jendela", () => {
    assert.equal(isReportRateLimited(2), false);
    assert.equal(isReportRateLimited(3), true);
  });

  it("jendela dihitung 10 menit ke belakang", () => {
    const now = new Date("2026-12-31T10:10:00.000Z");
    assert.equal(
      reportRateWindowStart(now).toISOString(),
      "2026-12-31T10:00:00.000Z"
    );
  });
});
