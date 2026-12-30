import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { escapeHtml } from "@/lib/html";

describe("escapeHtml", () => {
  it("menetralkan tag dan atribut", () => {
    assert.equal(
      escapeHtml(`<a href="x" onclick='y'>klik</a>`),
      "&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;klik&lt;/a&gt;"
    );
  });

  it("meng-escape & sekali saja", () => {
    assert.equal(escapeHtml("A & B &lt;"), "A &amp; B &amp;lt;");
  });

  it("membiarkan teks biasa apa adanya", () => {
    const text = "Kelembapan 80% (lembap), suhu 35°C";
    assert.equal(escapeHtml(text), text);
  });
});
