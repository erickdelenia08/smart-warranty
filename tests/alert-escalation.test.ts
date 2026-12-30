import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { isAlertEscalation } from "@/lib/constants";
import { AlertLevel } from "@/generated/prisma/enums";

const { NORMAL, WARNING, DANGER } = AlertLevel;

describe("isAlertEscalation", () => {
  it("true saat tingkat bahaya naik", () => {
    assert.equal(isAlertEscalation(NORMAL, WARNING), true);
    assert.equal(isAlertEscalation(NORMAL, DANGER), true);
    assert.equal(isAlertEscalation(WARNING, DANGER), true);
  });

  it("menganggap tanpa log sebelumnya sebagai NORMAL", () => {
    assert.equal(isAlertEscalation(undefined, WARNING), true);
    assert.equal(isAlertEscalation(null, DANGER), true);
    assert.equal(isAlertEscalation(undefined, NORMAL), false);
  });

  it("false saat tingkat bahaya tetap atau turun", () => {
    assert.equal(isAlertEscalation(NORMAL, NORMAL), false);
    assert.equal(isAlertEscalation(WARNING, WARNING), false);
    assert.equal(isAlertEscalation(DANGER, DANGER), false);
    assert.equal(isAlertEscalation(DANGER, WARNING), false);
    assert.equal(isAlertEscalation(WARNING, NORMAL), false);
  });
});
