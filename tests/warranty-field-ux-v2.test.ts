import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { AlertLevel, ReportStatus } from "@/generated/prisma/enums";
import { getPlainLanguageSensorHint } from "@/lib/constants";
import {
  isSafeWebPushEndpoint,
  staffPushSubscribeSchema,
  updateUnitWarrantySchema,
  validateReportTransition,
} from "@/lib/validations";

describe("validateReportTransition — transisi 1-arah strict", () => {
  it("PENDING -> IN_PROGRESS hanya valid jika technicianName terisi", () => {
    const valid = validateReportTransition({
      currentStatus: ReportStatus.PENDING,
      nextStatus: ReportStatus.IN_PROGRESS,
      technicianName: "Budi Santoso",
      hasRepairPhoto: false,
    });
    assert.deepEqual(valid, { valid: true });

    const validTrimmed = validateReportTransition({
      currentStatus: ReportStatus.PENDING,
      nextStatus: ReportStatus.IN_PROGRESS,
      technicianName: "  Pak Joko  ",
      hasRepairPhoto: false,
    });
    assert.deepEqual(validTrimmed, { valid: true });

    for (const emptyName of [null, undefined, "", "   "]) {
      const invalid = validateReportTransition({
        currentStatus: ReportStatus.PENDING,
        nextStatus: ReportStatus.IN_PROGRESS,
        technicianName: emptyName,
        hasRepairPhoto: false,
      });
      assert.equal(invalid.valid, false);
    }
  });

  it("menolak PENDING -> PENDING dan lompat PENDING -> RESOLVED", () => {
    const stayPending = validateReportTransition({
      currentStatus: ReportStatus.PENDING,
      nextStatus: ReportStatus.PENDING,
      technicianName: "Budi",
      hasRepairPhoto: false,
    });
    assert.equal(stayPending.valid, false);

    const jumpResolved = validateReportTransition({
      currentStatus: ReportStatus.PENDING,
      nextStatus: ReportStatus.RESOLVED,
      technicianName: "Budi",
      hasRepairPhoto: true,
    });
    assert.equal(jumpResolved.valid, false);
  });

  it("IN_PROGRESS -> IN_PROGRESS diizinkan", () => {
    const stayInProgress = validateReportTransition({
      currentStatus: ReportStatus.IN_PROGRESS,
      nextStatus: ReportStatus.IN_PROGRESS,
      technicianName: "Budi",
      hasRepairPhoto: false,
    });
    assert.deepEqual(stayInProgress, { valid: true });

    const stayWithoutTech = validateReportTransition({
      currentStatus: ReportStatus.IN_PROGRESS,
      nextStatus: ReportStatus.IN_PROGRESS,
      technicianName: null,
      hasRepairPhoto: false,
    });
    assert.deepEqual(stayWithoutTech, { valid: true });
  });

  it("IN_PROGRESS -> RESOLVED wajib technicianName & hasRepairPhoto, dan menolak mundur ke PENDING", () => {
    const validResolved = validateReportTransition({
      currentStatus: ReportStatus.IN_PROGRESS,
      nextStatus: ReportStatus.RESOLVED,
      technicianName: "Budi",
      hasRepairPhoto: true,
    });
    assert.deepEqual(validResolved, { valid: true });

    const noPhoto = validateReportTransition({
      currentStatus: ReportStatus.IN_PROGRESS,
      nextStatus: ReportStatus.RESOLVED,
      technicianName: "Budi",
      hasRepairPhoto: false,
    });
    assert.equal(noPhoto.valid, false);

    const noTech = validateReportTransition({
      currentStatus: ReportStatus.IN_PROGRESS,
      nextStatus: ReportStatus.RESOLVED,
      technicianName: "   ",
      hasRepairPhoto: true,
    });
    assert.equal(noTech.valid, false);

    const backToPending = validateReportTransition({
      currentStatus: ReportStatus.IN_PROGRESS,
      nextStatus: ReportStatus.PENDING,
      technicianName: "Budi",
      hasRepairPhoto: false,
    });
    assert.equal(backToPending.valid, false);
  });

  it("RESOLVED terkunci total untuk semua target status", () => {
    for (const nextStatus of [
      ReportStatus.PENDING,
      ReportStatus.IN_PROGRESS,
      ReportStatus.RESOLVED,
    ]) {
      const res = validateReportTransition({
        currentStatus: ReportStatus.RESOLVED,
        nextStatus,
        technicianName: "Budi",
        hasRepairPhoto: true,
      });
      assert.equal(res.valid, false);
    }
  });
});

describe("getPlainLanguageSensorHint — bahasa awam tanpa angka mentah", () => {
  it("mengembalikan null untuk non-IoT, tanpa log, atau kondisi NORMAL", () => {
    assert.equal(
      getPlainLanguageSensorHint(
        { temperature: 38, humidity: 85, gasLevel: 700, alertLevel: AlertLevel.DANGER },
        false
      ),
      null
    );

    assert.equal(getPlainLanguageSensorHint(null, true), null);
    assert.equal(getPlainLanguageSensorHint(undefined, true), null);

    assert.equal(
      getPlainLanguageSensorHint(
        { temperature: 28, humidity: 60, gasLevel: 150, alertLevel: AlertLevel.NORMAL },
        true
      ),
      null
    );
  });

  it("menghasilkan kalimat awam tanpa angka/satuan (°C, %, ppm) untuk anomali gas, lembap, panas", () => {
    const assertNoRawMetrics = (hint: string | null) => {
      assert.ok(hint && hint.length > 0, "hint tidak boleh kosong");
      assert.equal(/\d/.test(hint), false, `tidak boleh ada angka mentah: ${hint}`);
      assert.equal(hint.includes("°C"), false, `tidak boleh ada °C: ${hint}`);
      assert.equal(hint.includes("%"), false, `tidak boleh ada %: ${hint}`);
      assert.equal(/\bppm\b/i.test(hint), false, `tidak boleh ada ppm: ${hint}`);
    };

    const gasHint = getPlainLanguageSensorHint(
      { temperature: 29, humidity: 60, gasLevel: 650, alertLevel: AlertLevel.DANGER },
      true
    );
    assertNoRawMetrics(gasHint);
    assert.match(gasHint!, /gas|asap/i);

    const humidHint = getPlainLanguageSensorHint(
      { temperature: 29, humidity: 82, gasLevel: 120, alertLevel: AlertLevel.WARNING },
      true
    );
    assertNoRawMetrics(humidHint);
    assert.match(humidHint!, /lembap/i);

    const heatHint = getPlainLanguageSensorHint(
      { temperature: 36.5, humidity: 55, gasLevel: 120, alertLevel: AlertLevel.WARNING },
      true
    );
    assertNoRawMetrics(heatHint);
    assert.match(heatHint!, /panas/i);

    const combinedHint = getPlainLanguageSensorHint(
      { temperature: 36, humidity: 85, gasLevel: 500, alertLevel: AlertLevel.WARNING },
      true
    );
    assertNoRawMetrics(combinedHint);
    assert.match(combinedHint!, /gas|asap/i);
    assert.match(combinedHint!, /lembap/i);
    assert.match(combinedHint!, /panas/i);

    const fallbackHint = getPlainLanguageSensorHint(
      { temperature: 30, humidity: 65, gasLevel: 200, alertLevel: AlertLevel.WARNING },
      true
    );
    assertNoRawMetrics(fallbackHint);
  });
});

describe("isSafeWebPushEndpoint & staffPushSubscribeSchema — anti-SSRF", () => {
  const validEndpoints = [
    "https://fcm.googleapis.com/fcm/send/c8-token-xyz",
    "https://web.push.apple.com/QH9abc123",
    "https://updates.push.services.mozilla.com/wpush/v2/abc123",
  ];

  const validKeys = {
    p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8p8REfXRs",
    auth: "tBHItJI5svbpez7KI4CCXg",
  };

  it("menerima endpoint Web Push HTTPS publik valid", () => {
    for (const endpoint of validEndpoints) {
      assert.equal(isSafeWebPushEndpoint(endpoint), true, `harus aman: ${endpoint}`);
      const parsed = staffPushSubscribeSchema.safeParse({
        endpoint,
        keys: validKeys,
        label: "Chrome Teknisi",
      });
      assert.equal(parsed.success, true, `schema harus menerima: ${endpoint}`);
    }
  });

  it("menolak http://, host lokal/internal, IP private/link-local/IPv6 loopback, dan URL berkredensial", () => {
    const unsafeEndpoints = [
      "http://fcm.googleapis.com/fcm/send/abc",
      "https://localhost/push",
      "https://sub.localhost/push",
      "https://printer.local/push",
      "https://metadata.internal/push",
      "https://127.0.0.1/push",
      "https://10.0.0.15/push",
      "https://192.168.1.10/push",
      "https://172.16.0.1/push",
      "https://169.254.169.254/latest/meta-data",
      "https://[::1]/push",
      "https://[fe80::1]/push",
      "https://[::ffff:127.0.0.1]/push",
      "https://user:pass@fcm.googleapis.com/fcm/send/abc",
      "https://user@fcm.googleapis.com/fcm/send/abc",
      "https://singlelabel/push",
      "not-a-url",
      "",
    ];

    for (const endpoint of unsafeEndpoints) {
      assert.equal(isSafeWebPushEndpoint(endpoint), false, `harus ditolak: ${endpoint}`);
      const parsed = staffPushSubscribeSchema.safeParse({
        endpoint,
        keys: validKeys,
      });
      assert.equal(parsed.success, false, `schema harus menolak: ${endpoint}`);
    }
  });

  it("menolak field ekstra dan keys tidak lengkap pada staffPushSubscribeSchema", () => {
    const extraRoot = staffPushSubscribeSchema.safeParse({
      endpoint: validEndpoints[0],
      keys: validKeys,
      userId: "spoofed-user",
    });
    assert.equal(extraRoot.success, false);

    const extraKeys = staffPushSubscribeSchema.safeParse({
      endpoint: validEndpoints[0],
      keys: { ...validKeys, extra: "nope" },
    });
    assert.equal(extraKeys.success, false);

    const emptyAuth = staffPushSubscribeSchema.safeParse({
      endpoint: validEndpoints[0],
      keys: { p256dh: validKeys.p256dh, auth: "" },
    });
    assert.equal(emptyAuth.success, false);
  });
});

describe("updateUnitWarrantySchema — validasi BAST & durasi garansi", () => {
  it("menerima tanggal BAST dan durasi garansi valid (1..3650 hari)", () => {
    for (const payload of [
      { bastDate: "2026-01-15", warrantyDays: 1 },
      { bastDate: new Date("2026-03-01T00:00:00.000Z"), warrantyDays: 100 },
      { bastDate: "2026-06-01", warrantyDays: "130" },
      { bastDate: "2026-06-01", warrantyDays: 3650 },
    ]) {
      const parsed = updateUnitWarrantySchema.safeParse(payload);
      assert.equal(parsed.success, true, `harus valid: ${JSON.stringify(payload)}`);
    }
  });

  it("menolak durasi <= 0, desimal, > 3650, tanggal invalid, dan field ekstra", () => {
    const invalidPayloads: unknown[] = [
      { bastDate: "2026-01-15", warrantyDays: 0 },
      { bastDate: "2026-01-15", warrantyDays: -10 },
      { bastDate: "2026-01-15", warrantyDays: 30.5 },
      { bastDate: "2026-01-15", warrantyDays: 3651 },
      { bastDate: "bukan-tanggal", warrantyDays: 100 },
      { bastDate: "", warrantyDays: 100 },
      { bastDate: "2026-01-15", warrantyDays: 100, blockCode: "A-01" },
    ];

    for (const payload of invalidPayloads) {
      const parsed = updateUnitWarrantySchema.safeParse(payload);
      assert.equal(
        parsed.success,
        false,
        `harus ditolak: ${JSON.stringify(payload)}`
      );
    }
  });
});
