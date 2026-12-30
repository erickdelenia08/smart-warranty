import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { evaluateSensorAlert, isAlertEscalation } from "@/lib/constants";
import { AlertLevel } from "@/generated/prisma/enums";

const { NORMAL, WARNING, DANGER } = AlertLevel;

describe("evaluateSensorAlert", () => {
  it("NORMAL saat semua pembacaan di bawah ambang waspada", () => {
    assert.equal(
      evaluateSensorAlert({ temperature: 30, humidity: 65, gasLevel: 399 }),
      NORMAL
    );
  });

  it("WARNING saat gas 400–600 ppm, suhu > 34°C, atau kelembapan > 75%", () => {
    assert.equal(
      evaluateSensorAlert({ temperature: 28, humidity: 55, gasLevel: 400 }),
      WARNING
    );
    assert.equal(
      evaluateSensorAlert({ temperature: 28, humidity: 55, gasLevel: 600 }),
      WARNING
    );
    assert.equal(
      evaluateSensorAlert({ temperature: 34.5, humidity: 55, gasLevel: 80 }),
      WARNING
    );
    assert.equal(
      evaluateSensorAlert({ temperature: 28, humidity: 76, gasLevel: 80 }),
      WARNING
    );
  });

  it("DANGER saat gas > 600 ppm", () => {
    assert.equal(
      evaluateSensorAlert({ temperature: 28, humidity: 55, gasLevel: 601 }),
      DANGER
    );
  });
});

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
