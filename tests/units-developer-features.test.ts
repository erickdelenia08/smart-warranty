import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  buildUnitPortalPath,
  formatUnitRowItem,
  generateUnitQrToken,
  isPrismaUniqueConstraintError,
  normalizeOwnerName,
  safeParseJsonBody,
} from "@/lib/units";
import {
  createIotDeviceSchema,
  createUnitSchema,
  OWNER_NAME_MAX_LENGTH,
  revokeUnitAccessSchema,
  updateUnitOwnerSchema,
  updateUnitSensorSchema,
} from "@/lib/validations";

describe("generateUnitQrToken", () => {
  it("menghasilkan format unit-<sanitizedBlock>-<24-hex-chars> (entropi 96-bit)", () => {
    const token = generateUnitQrToken("A-01");
    assert.match(token, /^unit-a-01-[0-9a-f]{24}$/);

    const parts = token.split("-");
    const randomHex = parts[parts.length - 1];
    assert.equal(randomHex.length, 24);
  });

  it("mensanitasi blockCode dengan spasi/karakter khusus dan fallback ke 'property'", () => {
    const messyToken = generateUnitQrToken("  Blok A / 01#  ");
    assert.match(messyToken, /^unit-blok-a-01-[0-9a-f]{24}$/);

    const fallbackToken = generateUnitQrToken("   --- ///   ");
    assert.match(fallbackToken, /^unit-property-[0-9a-f]{24}$/);
  });

  it("menghasilkan token unik antar panggilan", () => {
    const generated = new Set<string>();
    const iterations = 50;
    for (let i = 0; i < iterations; i += 1) {
      generated.add(generateUnitQrToken("B-12"));
    }
    assert.equal(generated.size, iterations);
  });

  it("menjamin token baru selalu berbeda dari previousToken (termasuk saat bentrok percobaan pertama)", () => {
    const previousToken = "unit-a-01-aaaaaaaaaaaaaaaaaaaaaaaa";
    const rotated = generateUnitQrToken("A-01", previousToken);
    assert.notEqual(rotated, previousToken);
    assert.match(rotated, /^unit-a-01-[0-9a-f]{24}$/);

    // Verifikasi loop retry secara deterministik dengan memaksa percobaan pertama sama
    const originalGetRandomValues = globalThis.crypto.getRandomValues.bind(
      globalThis.crypto
    );
    let callCount = 0;
    globalThis.crypto.getRandomValues = (<T extends ArrayBufferView>(
      array: T
    ): T => {
      callCount += 1;
      const view = new Uint8Array(
        array.buffer,
        array.byteOffset,
        array.byteLength
      );
      view.fill(callCount === 1 ? 0xaa : 0xbb);
      return array;
    }) as typeof globalThis.crypto.getRandomValues;

    try {
      const deterministicRotated = generateUnitQrToken("A-01", previousToken);
      assert.equal(callCount, 2);
      assert.notEqual(deterministicRotated, previousToken);
      assert.equal(
        deterministicRotated,
        "unit-a-01-bbbbbbbbbbbbbbbbbbbbbbbb"
      );
    } finally {
      globalThis.crypto.getRandomValues = originalGetRandomValues;
    }
  });
});

describe("buildUnitPortalPath", () => {
  it("membentuk path portal /u/<token> dengan akurat", () => {
    assert.equal(
      buildUnitPortalPath("unit-a-01-9f8e7d6c5b4a3210fedcba98"),
      "/u/unit-a-01-9f8e7d6c5b4a3210fedcba98"
    );
    assert.equal(buildUnitPortalPath("custom-token-123"), "/u/custom-token-123");
  });
});

describe("normalizeOwnerName", () => {
  it("menghapus spasi berlebih dan mempertahankan nilai valid", () => {
    assert.equal(normalizeOwnerName("Budi Santoso"), "Budi Santoso");
    assert.equal(normalizeOwnerName("   Siti Rahma   "), "Siti Rahma");
  });

  it("mengubah string kosong, spasi saja, null, dan undefined menjadi null", () => {
    assert.equal(normalizeOwnerName(""), null);
    assert.equal(normalizeOwnerName("    "), null);
    assert.equal(normalizeOwnerName("\t\n  "), null);
    assert.equal(normalizeOwnerName(null), null);
    assert.equal(normalizeOwnerName(undefined), null);
  });
});

describe("formatUnitRowItem", () => {
  it("memetakan unit dengan garansi aktif, portalPath, devices, dan _count secara akurat (now deterministik)", () => {
    const now = new Date("2026-03-02T00:00:00.000Z");
    const row = formatUnitRowItem(
      {
        id: "unit_1",
        blockCode: "A-01",
        cluster: "Blok A",
        houseType: "Tipe 36/72",
        ownerName: "Budi Santoso",
        bastDate: new Date("2026-01-01T00:00:00.000Z"),
        warrantyDays: 100,
        qrToken: "unit-a-01-111122223333444455556666",
        devices: [
          {
            id: "dev_1",
            deviceCode: "KIT-ESP32-01",
            mode: "RETENTION_KIT",
            isActive: true,
            lastSeenAt: new Date("2026-03-01T12:30:00.000Z"),
          },
          {
            id: "dev_2",
            deviceCode: "KIT-ESP32-02",
            mode: "RETENTION_KIT",
            isActive: true,
            lastSeenAt: null,
          },
        ],
        _count: {
          reports: 3,
          sensorLogs: 145,
        },
      },
      now
    );

    assert.equal(row.id, "unit_1");
    assert.equal(row.blockCode, "A-01");
    assert.equal(row.ownerName, "Budi Santoso");
    assert.equal(row.bastDate, "2026-01-01T00:00:00.000Z");
    assert.equal(row.portalPath, "/u/unit-a-01-111122223333444455556666");
    assert.deepEqual(row.warranty, {
      isActive: true,
      remainingDays: 40,
      expiredAt: "2026-04-11T00:00:00.000Z",
    });
    assert.deepEqual(row.devices, [
      {
        id: "dev_1",
        deviceCode: "KIT-ESP32-01",
        mode: "RETENTION_KIT",
        isActive: true,
        lastSeenAt: "2026-03-01T12:30:00.000Z",
      },
      {
        id: "dev_2",
        deviceCode: "KIT-ESP32-02",
        mode: "RETENTION_KIT",
        isActive: true,
        lastSeenAt: null,
      },
    ]);
    assert.deepEqual(row._count, {
      reports: 3,
      sensorLogs: 145,
    });
  });

  it("membulatkan ke atas sisa hari parsial saat garansi masih aktif", () => {
    const now = new Date("2026-04-10T12:00:00.000Z"); // 12 jam sebelum expiredAt
    const row = formatUnitRowItem(
      {
        id: "unit_partial",
        blockCode: "A-02",
        cluster: "Blok A",
        houseType: "Tipe 36/72",
        ownerName: null,
        bastDate: "2026-01-01T00:00:00.000Z",
        warrantyDays: 100,
        qrToken: "unit-a-02-abcdef0123456789abcdef01",
      },
      now
    );

    assert.equal(row.warranty.isActive, true);
    assert.equal(row.warranty.remainingDays, 1);
    assert.deepEqual(row.devices, []);
    assert.deepEqual(row._count, { reports: 0, sensorLogs: 0 });
  });

  it("menandai garansi berakhir (isActive: false, remainingDays: 0) saat melewati atau tepat di batas expiredAt", () => {
    const expiredNow = new Date("2026-06-01T00:00:00.000Z");
    const expiredRow = formatUnitRowItem(
      {
        id: "unit_expired",
        blockCode: "B-05",
        cluster: "Blok B",
        houseType: "Tipe 45/90",
        ownerName: null,
        bastDate: "2026-01-01T00:00:00.000Z",
        warrantyDays: 100,
        qrToken: "unit-b-05-00112233445566778899aabb",
      },
      expiredNow
    );

    assert.deepEqual(expiredRow.warranty, {
      isActive: false,
      remainingDays: 0,
      expiredAt: "2026-04-11T00:00:00.000Z",
    });

    const exactBoundaryNow = new Date("2026-04-11T00:00:00.000Z");
    const boundaryRow = formatUnitRowItem(
      {
        id: "unit_boundary",
        blockCode: "B-06",
        cluster: "Blok B",
        houseType: "Tipe 45/90",
        ownerName: "Dewi",
        bastDate: "2026-01-01T00:00:00.000Z",
        warrantyDays: 100,
        qrToken: "unit-b-06-00112233445566778899ccdd",
      },
      exactBoundaryNow
    );

    assert.equal(boundaryRow.warranty.isActive, false);
    assert.equal(boundaryRow.warranty.remainingDays, 0);
  });
});

describe("safeParseJsonBody & isPrismaUniqueConstraintError", () => {
  it("mem-parse JSON valid dengan benar", async () => {
    const req = new Request("http://localhost/api/units", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ownerName: "Andi" }),
    });

    const result = await safeParseJsonBody(req);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.deepEqual(result.data, { ownerName: "Andi" });
    }
  });

  it("mengembalikan { ok: false } untuk malformed JSON tanpa melempar exception", async () => {
    const req = new Request("http://localhost/api/units", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ ownerName: 'malformed'",
    });

    const result = await safeParseJsonBody(req);
    assert.deepEqual(result, { ok: false });
  });

  it("menangani empty body sesuai opsi allowEmpty: false vs allowEmpty: true", async () => {
    const emptyReqDefault = new Request("http://localhost/api/units/1", {
      method: "PATCH",
      body: "",
    });
    assert.deepEqual(await safeParseJsonBody(emptyReqDefault), { ok: false });

    const whitespaceReqFalse = new Request("http://localhost/api/units/1", {
      method: "PATCH",
      body: "   ",
    });
    assert.deepEqual(
      await safeParseJsonBody(whitespaceReqFalse, { allowEmpty: false }),
      { ok: false }
    );

    const emptyReqTrue = new Request(
      "http://localhost/api/units/1/revoke-access",
      {
        method: "POST",
        body: "",
      }
    );
    assert.deepEqual(
      await safeParseJsonBody(emptyReqTrue, { allowEmpty: true }),
      { ok: true, data: {} }
    );

    const whitespaceReqTrue = new Request(
      "http://localhost/api/units/1/revoke-access",
      {
        method: "POST",
        body: "  \n\t ",
      }
    );
    assert.deepEqual(
      await safeParseJsonBody(whitespaceReqTrue, { allowEmpty: true }),
      { ok: true, data: {} }
    );
  });

  it("mendeteksi Prisma unique constraint error (P2002) secara akurat", () => {
    assert.equal(isPrismaUniqueConstraintError({ code: "P2002" }), true);
    assert.equal(
      isPrismaUniqueConstraintError(
        Object.assign(new Error("Unique constraint failed"), { code: "P2002" })
      ),
      true
    );

    assert.equal(isPrismaUniqueConstraintError({ code: "P2025" }), false);
    assert.equal(isPrismaUniqueConstraintError(new Error("Other")), false);
    assert.equal(isPrismaUniqueConstraintError(null), false);
    assert.equal(isPrismaUniqueConstraintError(undefined), false);
    assert.equal(isPrismaUniqueConstraintError("P2002"), false);
    assert.equal(isPrismaUniqueConstraintError({}), false);
  });
});

describe("createUnitSchema", () => {
  it("menerima payload valid, mengisi default warrantyDays=100, dan menormalisasi ownerName", () => {
    const valid = createUnitSchema.safeParse({
      blockCode: "  C-12  ",
      cluster: " Blok C ",
      houseType: " Tipe 45/90 ",
      ownerName: "  Andi Pratama  ",
      bastDate: "2026-03-01",
    });

    assert.equal(valid.success, true);
    if (valid.success) {
      assert.equal(valid.data.blockCode, "C-12");
      assert.equal(valid.data.cluster, "Blok C");
      assert.equal(valid.data.houseType, "Tipe 45/90");
      assert.equal(valid.data.ownerName, "Andi Pratama");
      assert.equal(valid.data.warrantyDays, 100);
      assert.ok(valid.data.bastDate instanceof Date);
    }

    const emptyOwner = createUnitSchema.safeParse({
      blockCode: "C-13",
      cluster: "Blok C",
      houseType: "Tipe 36/72",
      ownerName: "   ",
      bastDate: "2026-03-01",
      warrantyDays: 180,
    });
    assert.equal(emptyOwner.success, true);
    if (emptyOwner.success) {
      assert.equal(emptyOwner.data.ownerName, null);
      assert.equal(emptyOwner.data.warrantyDays, 180);
    }
  });

  it("menolak field wajib kosong, warrantyDays <= 0 / desimal, tanggal tidak valid, dan ownerName > 100 karakter", () => {
    assert.equal(
      createUnitSchema.safeParse({
        blockCode: "   ",
        cluster: "Blok C",
        houseType: "Tipe 36/72",
        bastDate: "2026-03-01",
      }).success,
      false
    );

    assert.equal(
      createUnitSchema.safeParse({
        blockCode: "C-14",
        cluster: "Blok C",
        houseType: "Tipe 36/72",
        bastDate: "bukan-tanggal",
      }).success,
      false
    );

    assert.equal(
      createUnitSchema.safeParse({
        blockCode: "C-14",
        cluster: "Blok C",
        houseType: "Tipe 36/72",
        bastDate: "2026-03-01",
        warrantyDays: 0,
      }).success,
      false
    );

    assert.equal(
      createUnitSchema.safeParse({
        blockCode: "C-14",
        cluster: "Blok C",
        houseType: "Tipe 36/72",
        bastDate: "2026-03-01",
        warrantyDays: 30.5,
      }).success,
      false
    );

    assert.equal(
      createUnitSchema.safeParse({
        blockCode: "C-14",
        cluster: "Blok C",
        houseType: "Tipe 36/72",
        bastDate: "2026-03-01",
        ownerName: "a".repeat(OWNER_NAME_MAX_LENGTH + 1),
      }).success,
      false
    );
  });
});

describe("updateUnitOwnerSchema", () => {
  it("menerima nama pemilik valid (termasuk trim & tepat 100 karakter)", () => {
    const res = updateUnitOwnerSchema.safeParse({ ownerName: "  Nama Baru  " });
    assert.equal(res.success, true);
    if (res.success) {
      assert.deepEqual(res.data, { ownerName: "Nama Baru" });
    }

    const maxLen = "x".repeat(OWNER_NAME_MAX_LENGTH);
    const maxRes = updateUnitOwnerSchema.safeParse({ ownerName: maxLen });
    assert.equal(maxRes.success, true);
    if (maxRes.success) {
      assert.equal(maxRes.data.ownerName, maxLen);
    }
  });

  it("menerima { ownerName: '' }, spasi saja, dan { ownerName: null } menjadi null", () => {
    for (const input of [
      { ownerName: "" },
      { ownerName: "   " },
      { ownerName: null },
    ]) {
      const res = updateUnitOwnerSchema.safeParse(input);
      assert.equal(res.success, true);
      if (res.success) {
        assert.deepEqual(res.data, { ownerName: null });
      }
    }
  });

  it("MENOLAK empty object {} dan tipe non-string/non-null", () => {
    assert.equal(updateUnitOwnerSchema.safeParse({}).success, false);
    assert.equal(
      updateUnitOwnerSchema.safeParse({ ownerName: 12345 }).success,
      false
    );
    assert.equal(
      updateUnitOwnerSchema.safeParse({ ownerName: true }).success,
      false
    );
  });

  it("MENOLAK field tambahan (strict anti mass-assignment)", () => {
    const withBlockCode = updateUnitOwnerSchema.safeParse({
      ownerName: "X",
      blockCode: "Z-99",
    });
    assert.equal(withBlockCode.success, false);
    if (!withBlockCode.success) {
      assert.ok(
        withBlockCode.error.issues.some((i) => i.code === "unrecognized_keys")
      );
    }

    const onlyCluster = updateUnitOwnerSchema.safeParse({ cluster: "Blok Z" });
    assert.equal(onlyCluster.success, false);

    const withQrToken = updateUnitOwnerSchema.safeParse({
      ownerName: "X",
      qrToken: "hacked-token",
    });
    assert.equal(withQrToken.success, false);
  });

  it("MENOLAK nama pemilik lebih dari 100 karakter", () => {
    const res = updateUnitOwnerSchema.safeParse({
      ownerName: "a".repeat(OWNER_NAME_MAX_LENGTH + 1),
    });
    assert.equal(res.success, false);
  });
});

describe("revokeUnitAccessSchema", () => {
  it("menggunakan default ownerAction: 'CLEAR' untuk payload kosong {}", () => {
    const res = revokeUnitAccessSchema.safeParse({});
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.ownerAction, "CLEAR");
    }
  });

  it("menerima { ownerAction: 'CLEAR' } dan menolak CLEAR jika newOwnerName diisi", () => {
    assert.equal(
      revokeUnitAccessSchema.safeParse({ ownerAction: "CLEAR" }).success,
      true
    );
    assert.equal(
      revokeUnitAccessSchema.safeParse({
        ownerAction: "CLEAR",
        newOwnerName: null,
      }).success,
      true
    );
    assert.equal(
      revokeUnitAccessSchema.safeParse({
        ownerAction: "CLEAR",
        newOwnerName: "   ",
      }).success,
      true
    );

    const invalidClear = revokeUnitAccessSchema.safeParse({
      ownerAction: "CLEAR",
      newOwnerName: "Seharusnya Kosong",
    });
    assert.equal(invalidClear.success, false);
  });

  it("menerima { ownerAction: 'REPLACE', newOwnerName: 'Pemilik Baru' } dengan trim & batas 100 char", () => {
    const res = revokeUnitAccessSchema.safeParse({
      ownerAction: "REPLACE",
      newOwnerName: "  Pemilik Baru  ",
    });
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.ownerAction, "REPLACE");
      assert.equal(res.data.newOwnerName, "Pemilik Baru");
    }

    const maxRes = revokeUnitAccessSchema.safeParse({
      ownerAction: "REPLACE",
      newOwnerName: "b".repeat(OWNER_NAME_MAX_LENGTH),
    });
    assert.equal(maxRes.success, true);
  });

  it("MENOLAK { ownerAction: 'REPLACE' } tanpa newOwnerName, null, kosong, atau spasi saja", () => {
    for (const payload of [
      { ownerAction: "REPLACE" },
      { ownerAction: "REPLACE", newOwnerName: null },
      { ownerAction: "REPLACE", newOwnerName: "" },
      { ownerAction: "REPLACE", newOwnerName: "     " },
    ]) {
      const res = revokeUnitAccessSchema.safeParse(payload);
      assert.equal(res.success, false);
    }
  });

  it("MENOLAK field ekstra (strict), ownerAction tidak dikenal, dan newOwnerName > 100 karakter", () => {
    const extraOnClear = revokeUnitAccessSchema.safeParse({
      ownerAction: "CLEAR",
      blockCode: "A-01",
    });
    assert.equal(extraOnClear.success, false);
    if (!extraOnClear.success) {
      assert.ok(
        extraOnClear.error.issues.some((i) => i.code === "unrecognized_keys")
      );
    }

    const extraOnReplace = revokeUnitAccessSchema.safeParse({
      ownerAction: "REPLACE",
      newOwnerName: "Pemilik Baru",
      qrToken: "custom-override",
    });
    assert.equal(extraOnReplace.success, false);

    const badEnum = revokeUnitAccessSchema.safeParse({
      ownerAction: "KEEP",
    });
    assert.equal(badEnum.success, false);

    const tooLong = revokeUnitAccessSchema.safeParse({
      ownerAction: "REPLACE",
      newOwnerName: "c".repeat(OWNER_NAME_MAX_LENGTH + 1),
    });
    assert.equal(tooLong.success, false);
  });
});

describe("updateUnitSensorSchema & createUnitSchema hasSensor", () => {
  it("createUnitSchema default hasSensor=false dan menerima hasSensor=true dengan deviceId opsional", () => {
    const defaultParsed = createUnitSchema.safeParse({
      blockCode: "C-01",
      cluster: "Blok C",
      houseType: "Tipe 45/90",
      bastDate: "2026-12-01",
    });
    assert.equal(defaultParsed.success, true);
    if (defaultParsed.success) {
      assert.equal(defaultParsed.data.hasSensor, false);
    }

    const withSensor = createUnitSchema.safeParse({
      blockCode: "C-02",
      cluster: "Blok C",
      houseType: "Tipe 45/90",
      bastDate: "2026-12-01",
      hasSensor: true,
      deviceId: "dev-123",
    });
    assert.equal(withSensor.success, true);
    if (withSensor.success) {
      assert.equal(withSensor.data.hasSensor, true);
      assert.equal(withSensor.data.deviceId, "dev-123");
    }
  });

  it("updateUnitSensorSchema memvalidasi hasSensor boolean secara strict", () => {
    const onParsed = updateUnitSensorSchema.safeParse({
      hasSensor: true,
      deviceId: "dev-02",
    });
    assert.equal(onParsed.success, true);

    const offParsed = updateUnitSensorSchema.safeParse({
      hasSensor: false,
      deviceId: "",
    });
    assert.equal(offParsed.success, true);
    if (offParsed.success) {
      assert.equal(offParsed.data.deviceId, null);
    }

    assert.equal(
      updateUnitSensorSchema.safeParse({ hasSensor: "yes" }).success,
      false
    );
    assert.equal(
      updateUnitSensorSchema.safeParse({
        hasSensor: true,
        blockCode: "HACK",
      }).success,
      false
    );
  });
});

describe("createIotDeviceSchema", () => {
  it("menerima payload valid dengan default mode RETENTION_KIT dan key/unitId opsional", () => {
    const parsed = createIotDeviceSchema.safeParse({
      deviceCode: "  KIT-ESP32-03  ",
      deviceKey: "",
      unitId: "",
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.deviceCode, "KIT-ESP32-03");
      assert.equal(parsed.data.mode, "RETENTION_KIT");
      assert.equal(parsed.data.deviceKey, null);
      assert.equal(parsed.data.unitId, null);
    }
  });

  it("menolak deviceCode tidak valid, deviceKey < 8 char, dan field ekstra (strict)", () => {
    assert.equal(
      createIotDeviceSchema.safeParse({ deviceCode: "KIT 03!" }).success,
      false
    );
    assert.equal(
      createIotDeviceSchema.safeParse({
        deviceCode: "KIT-ESP32-04",
        deviceKey: "short",
      }).success,
      false
    );
    assert.equal(
      createIotDeviceSchema.safeParse({
        deviceCode: "KIT-ESP32-04",
        isActive: false,
      }).success,
      false
    );
  });
});
