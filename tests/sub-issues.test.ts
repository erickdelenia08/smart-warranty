import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { parseSubIssues } from "@/lib/sub-issues";

describe("parseSubIssues", () => {
  it("memecah teks yang dipisah koma", () => {
    assert.deepEqual(parseSubIssues("Bocor/bercak air, Sambungan retak"), [
      "Bocor/bercak air",
      "Sambungan retak",
    ]);
  });

  it("membaca array JSON dari data lama", () => {
    assert.deepEqual(parseSubIssues('["Rangka berkarat","Baut longgar"]'), [
      "Rangka berkarat",
      "Baut longgar",
    ]);
  });

  it("tetap aman untuk JSON rusak dan nilai kosong", () => {
    assert.deepEqual(parseSubIssues("[Retak, Lepas"), ["[Retak", "Lepas"]);
    assert.deepEqual(parseSubIssues(""), []);
    assert.deepEqual(parseSubIssues(null), []);
  });
});
