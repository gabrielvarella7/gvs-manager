import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseAssuntoLines } from "./colar-lista.ts";

describe("parseAssuntoLines", () => {
  it("split + trim + skip empty", () => {
    assert.deepEqual(
      parseAssuntoLines("  Alfa  \n\nBeta\n  \nGama\r\n"),
      ["Alfa", "Beta", "Gama"],
    );
  });

  it("strips leading N- / N – / N.", () => {
    assert.deepEqual(
      parseAssuntoLines("1- Norma A\n2 – Norma B\n3. Norma C\n10- Norma D"),
      ["Norma A", "Norma B", "Norma C", "Norma D"],
    );
  });

  it("keeps names that look like numbers elsewhere", () => {
    assert.deepEqual(parseAssuntoLines("NR-10\n1- NR-12"), ["NR-10", "NR-12"]);
  });

  it("empty text → []", () => {
    assert.deepEqual(parseAssuntoLines(""), []);
    assert.deepEqual(parseAssuntoLines("  \n\t\n"), []);
  });
});
