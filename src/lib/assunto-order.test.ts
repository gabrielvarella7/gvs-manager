import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  insertAssuntoBelow,
  labelsAfterInsertBelow,
} from "./assunto-order.ts";

describe("insertAssuntoBelow / labelsAfterInsertBelow", () => {
  it("insere abaixo do 8º e renumera 9→10 na UI", () => {
    const nomes = [
      "A",
      "B",
      "C",
      "D",
      "E",
      "F",
      "G",
      "H", // índice 7 = assunto 8
      "I", // era 9
      "J",
    ];
    const labels = labelsAfterInsertBelow(
      nomes,
      7,
      "Novo assunto longo para teste",
    );
    assert.equal(labels[7], "8- H");
    assert.equal(labels[8], "9- Novo assunto longo para teste");
    assert.equal(labels[9], "10- I");
    assert.equal(labels[10], "11- J");
    assert.equal(labels.length, 11);
  });

  it("insere abaixo do primeiro", () => {
    const next = insertAssuntoBelow(["um", "dois"], 0, "meio");
    assert.deepEqual(next, ["um", "meio", "dois"]);
  });

  it("insere abaixo do último", () => {
    const next = insertAssuntoBelow(["um", "dois"], 1, "três");
    assert.deepEqual(next, ["um", "dois", "três"]);
  });
});
